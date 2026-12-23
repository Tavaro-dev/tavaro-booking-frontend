import type { Sql, TransactionSql } from "postgres";
import { db } from "./db.ts";
import { passFor } from "./access.ts";
import { indiaNow, publicSettings, saleState, SettingsSchema, TicketRulesSchema, type Promo } from "./offer.ts";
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

/** Add-ons taken on each slot, by the same rule. */
export async function extrasUsed(q: Q, slotIds: string[]) {
  return q<{ slotId: string; id: string; count: number }[]>`
    select o.slot_id as "slotId", x.id, sum(x.count)::int as count
    from orders o cross join lateral jsonb_to_recordset(o.extras) as x(id text, count int)
    where o.slot_id = any(${slotIds}::uuid[]) and (o.status = 'paid' or (o.status = 'pending' and o.hold_expires_at > clock_timestamp()))
    group by 1, 2`;
}

/** What is left of each discount that has a limit, in tickets. */
export async function promosLeft(q: Q, eventId: string, promos: Promo[]): Promise<Record<string, number>> {
  const limited = promos.filter((p) => p.limit !== null);
  if (!limited.length) return {};
  const used = await q<{ id: string; tickets: number }[]>`
    select x.id, sum(x.tickets)::int as tickets
    from orders o join event_slots s on s.id = o.slot_id cross join lateral jsonb_to_recordset(o.promos) as x(id text, tickets int)
    where s.event_id = ${eventId} and (o.status = 'paid' or (o.status = 'pending' and o.hold_expires_at > clock_timestamp())) group by 1`;
  return Object.fromEntries(limited.map((p) => [p.id, Math.max(0, p.limit! - (used.find((u) => u.id === p.id)?.tickets ?? 0))]));
}

/**
 * Published events with a slot still to come, soonest first; or just the one asked for. The list leaves out events
 * that aren't public. One asked for by id may need a password: compare `pass` before showing any of it.
 */
export async function getEvents(id?: string): Promise<(EventInfo & { pass: string })[]> {
  const sql = db();
  const events = await sql<(Omit<EventInfo, "slots" | "ticketTypes" | "settings" | "codes"> & { settings: unknown })[]>`
    select id, title, description, about, category, venue, duration, '/photos/' || image_id as "imageSrc", image_alt as "imageAlt", settings
    from events where status = 'published' and (goes_live_at is null or goes_live_at <= now())
      ${id === undefined ? sql`and coalesce(settings->>'access', 'public') = 'public'` : sql`and id = ${id}`}`;
  const ids = events.map((e) => e.id);
  const slots = await sql<{ id: string; eventId: string; startsAt: Date; capacity: number }[]>`
    select id, event_id as "eventId", starts_at as "startsAt", capacity from event_slots
    where event_id = any(${ids}) and starts_at > now() order by starts_at`;
  const types = await sql<(TicketType & { eventId: string })[]>`
    select id, event_id as "eventId", name, description, price, admits, quantity, rules from ticket_types
    where event_id = any(${ids}) order by position, name`;
  const [used, extras] = await Promise.all([usage(sql, slots.map((s) => s.id)), extrasUsed(sql, slots.map((s) => s.id))]);

  return (await Promise.all(events.map(async ({ settings: stored, ...event }) => {
    const settings = SettingsSchema.parse(stored);
    const left = await promosLeft(sql, event.id, settings.promos);
    const all = types.filter((t) => t.eventId === event.id).map(({ eventId: _, ...t }) => ({ ...t, rules: TicketRulesSchema.parse(t.rules) }));
    return {
      ...event,
      pass: settings.access === "password" ? passFor(settings.password) : "",
      settings: { ...publicSettings(settings), promos: publicSettings(settings).promos.filter((p) => left[p.id] !== 0) },
      codes: settings.promos.some((p) => p.kind === "code"),
      slots: slots
        .filter((s) => s.eventId === event.id)
        .map((s): Slot => {
          const mine = used.filter((u) => u.slotId === s.id);
          return {
            id: s.id,
            startsAt: s.startsAt.toISOString(),
            left: Math.max(0, s.capacity - mine.reduce((n, u) => n + u.people, 0)),
            sold: Object.fromEntries(mine.map((u) => [u.typeId, u.count])),
            extras: Object.fromEntries(extras.filter((x) => x.slotId === s.id).map((x) => [x.id, x.count])),
          };
        }),
      ticketTypes: all.filter((t) => !t.rules.hidden),
      sellable: all.length > 0,
    };
  })))
    .filter((e) => e.slots.length && e.sellable)
    .map(({ sellable: _, ...e }) => e)
    .sort((a, b) => Number(b.settings.pin) - Number(a.settings.pin) || a.slots[0].startsAt.localeCompare(b.slots[0].startsAt));
}

/** A code a guest typed: the discount it gives and the tickets it shows. Undefined when it isn't one, or has run out. */
export async function useCode(eventId: string, code: string): Promise<{ promo: Promo; ticketTypes: TicketType[]; pass: string } | undefined> {
  const sql = db();
  const [event] = await sql<{ settings: unknown }[]>`select settings from events where id = ${eventId} and status = 'published' and (goes_live_at is null or goes_live_at <= now())`;
  if (!event) return undefined;
  const settings = SettingsSchema.parse(event.settings);
  const promo = settings.promos.find((p) => p.kind === "code" && p.name.toUpperCase() === code.trim().toUpperCase());
  if (!promo || saleState(promo, indiaNow()) !== "live" || (await promosLeft(sql, eventId, [promo]))[promo.id] === 0) return undefined;
  const types = promo.reveal ? await sql<TicketType[]>`select id, name, description, price, admits, quantity, rules from ticket_types where event_id = ${eventId} order by position, name` : [];
  return {
    promo: { ...promo, limit: null }, pass: settings.access === "password" ? passFor(settings.password) : "",
    ticketTypes: types.map((t) => ({ ...t, rules: TicketRulesSchema.parse(t.rules) })).filter((t) => t.rules.hidden),
  };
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
        from ticket_types t where t.event_id = e.id and coalesce(t.rules->>'hidden', 'false') = 'false') as "ticketTypes"
    from events e where e.status = 'published' and (e.goes_live_at is null or e.goes_live_at <= now()) and coalesce(e.settings->>'access', 'public') = 'public'
      and exists (select 1 from event_slots s where s.event_id = e.id) and exists (select 1 from ticket_types t where t.event_id = e.id and coalesce(t.rules->>'hidden', 'false') = 'false')`;
}

export async function getImage(id: string): Promise<{ type: string; bytes: Uint8Array } | undefined> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return undefined;
  const [image] = await db()<{ type: string; bytes: Uint8Array }[]>`select type, bytes from images where id::text = ${id}`;
  return image;
}
