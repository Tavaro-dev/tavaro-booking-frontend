import type { Sql, TransactionSql } from "postgres";
import { db } from "./db.ts";
import type { EventInfo, Slot, TicketType } from "./rules.ts";

type Q = Sql | TransactionSql;

/** Places taken on each slot: paid orders, and pending ones still inside their hold. */
export async function usage(q: Q, slotIds: string[]) {
  return q<{ slotId: string; typeId: string; count: number; people: number }[]>`
    select o.slot_id as "slotId", i.ticket_type_id as "typeId",
      sum(i.count)::int as count, sum(i.count * i.admits)::int as people
    from orders o join order_items i on i.order_id = o.id
    where o.slot_id = any(${slotIds}::uuid[])
      and (o.status = 'paid' or (o.status = 'pending' and o.hold_expires_at > clock_timestamp()))
    group by 1, 2`;
}

/** Published events with a slot still to come, soonest first; or just the one asked for. */
export async function getEvents(id?: string): Promise<EventInfo[]> {
  const sql = db();
  const events = await sql<Omit<EventInfo, "slots" | "ticketTypes">[]>`
    select id, title, description, category, venue, duration, '/photos/' || image_id as "imageSrc", image_alt as "imageAlt"
    from events where status = 'published' ${id === undefined ? sql`` : sql`and id = ${id}`}`;
  const ids = events.map((e) => e.id);
  const slots = await sql<{ id: string; eventId: string; startsAt: Date; capacity: number }[]>`
    select id, event_id as "eventId", starts_at as "startsAt", capacity from event_slots
    where event_id = any(${ids}) and starts_at > now() order by starts_at`;
  const types = await sql<(TicketType & { eventId: string })[]>`
    select id, event_id as "eventId", name, description, price, admits, quantity from ticket_types
    where event_id = any(${ids}) order by position, name`;
  const used = await usage(sql, slots.map((s) => s.id));

  return events
    .map((event) => ({
      ...event,
      slots: slots
        .filter((s) => s.eventId === event.id)
        .map((s): Slot => {
          const mine = used.filter((u) => u.slotId === s.id);
          return {
            id: s.id,
            startsAt: s.startsAt.toISOString(),
            left: Math.max(0, s.capacity - mine.reduce((n, u) => n + u.people, 0)),
            sold: Object.fromEntries(mine.map((u) => [u.typeId, u.count])),
          };
        }),
      ticketTypes: types.filter((t) => t.eventId === event.id).map(({ eventId: _, ...t }) => t),
    }))
    .filter((e) => e.slots.length && e.ticketTypes.length)
    .sort((a, b) => a.slots[0].startsAt.localeCompare(b.slots[0].startsAt));
}

export type PublicEvent = Pick<EventInfo, "id" | "title" | "description" | "category" | "venue" | "duration" | "imageSrc" | "imageAlt"> & {
  about: string;
  slots: string[];
  ticketTypes: { id: string; name: string; description: string; price: number }[];
};

/** For the landing site: every published event, finished ones too, so they move to its past experiences. */
export async function getPublicEvents(): Promise<PublicEvent[]> {
  return db()<PublicEvent[]>`
    select e.id, e.title, e.description, e.about, e.category, e.venue, e.duration, '/photos/' || e.image_id as "imageSrc", e.image_alt as "imageAlt",
      (select json_agg(s.starts_at order by s.starts_at) from event_slots s where s.event_id = e.id) as slots,
      (select json_agg(json_build_object('id', t.id, 'name', t.name, 'description', t.description, 'price', t.price) order by t.position, t.name)
        from ticket_types t where t.event_id = e.id) as "ticketTypes"
    from events e where e.status = 'published'
      and exists (select 1 from event_slots s where s.event_id = e.id) and exists (select 1 from ticket_types t where t.event_id = e.id)`;
}

export async function getImage(id: string): Promise<{ type: string; bytes: Uint8Array } | undefined> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return undefined;
  const [image] = await db()<{ type: string; bytes: Uint8Array }[]>`select type, bytes from images where id::text = ${id}`;
  return image;
}
