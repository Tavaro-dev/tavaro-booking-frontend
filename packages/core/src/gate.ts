/** Letting people in. Callers check who is signed in. */
import type { TransactionSql } from "postgres";
import { db } from "./db.ts";

export type GateSlot = { id: string; title: string; venue: string; startsAt: Date; today: boolean; arrived: number; sold: number; /** People on guest lists, and how many of them are in. */ listed: number; listArrived: number };

/** Dates staff can scan for: from yesterday's (an event may run past midnight) on, soonest first. */
export async function listGateSlots(id?: string): Promise<GateSlot[]> {
  const sql = db();
  return sql<GateSlot[]>`
    select s.id, e.title, e.venue, s.starts_at as "startsAt",
      (s.starts_at at time zone 'Asia/Kolkata')::date = (now() at time zone 'Asia/Kolkata')::date
        or s.starts_at between now() - interval '8 hours' and now() as today, -- one that runs past midnight
      count(t.checked_in_at)::int as arrived, count(t.id)::int as sold,
      (select coalesce(sum(1 + g.plus), 0) from guest_lists l join list_guests g on g.list_id = l.id where l.event_id = e.id)::int as listed,
      (select count(*) from list_entries where slot_id = s.id)::int as "listArrived"
    from event_slots s join events e on e.id = s.event_id
    left join orders o on o.slot_id = s.id and o.status = 'paid' left join tickets t on t.order_id = o.id
    where e.status <> 'cancelled' and s.starts_at > now() - interval '1 day' ${id === undefined ? sql`` : sql`and s.id::text = ${id}`}
    group by s.id, e.id having e.status = 'published' or count(t.id) > 0
    order by s.starts_at, e.title`;
}

type Extra = { name: string; count: number };
/** What to hand over at the gate: the add-ons, not the donations. */
const addons = (extras: (Extra & { id: string })[], donations: { id: string }[] | null): Extra[] =>
  extras.filter((x) => !donations?.some((d) => d.id === x.id)).map(({ name, count }) => ({ name, count }));

export type CheckIn =
  | { outcome: "enter"; id: string; guest: string; ticket: string; position: number; of: number; section: string; extras: Extra[]; /** The booking's tickets not in yet. */ others: string[] }
  | { outcome: "used"; guest: string; ticket: string; at: string; secondsAgo: number; by: string }
  | { outcome: "wrong-date"; title: string; startsAt: string }
  | { outcome: "cancelled"; guest: string }
  | { outcome: "unknown" };

/** A code as the QR holds it, or as typed: spaces, small letters and the look-alikes O, I and L are forgiven. */
export const readCode = (text: string) => text.toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");

/** Marks a ticket used if, and only if, it is good for this date. */
export async function checkIn(staffId: string, slotId: string, scanned: string): Promise<CheckIn> {
  const code = readCode(scanned.slice(0, 200));
  if (!/^[0-9A-HJKMNP-TV-Z]{16}$/.test(code)) return { outcome: "unknown" };
  return db().begin(async (tx): Promise<CheckIn> => {
    // The locks make two gates scanning one ticket take turns, and a cancellation wait for the entry or stop it.
    const [t] = await tx`
      select t.id, t.position, t.checked_in_at as at, extract(epoch from clock_timestamp() - t.checked_in_at)::int as ago, t.checked_in_by,
        o.id as order_id, o.name as guest, o.status, o.slot_id, o.extras, s.starts_at, e.title, e.status as event_status, e.settings->'donations' as donations
      from tickets t join orders o on o.id = t.order_id join event_slots s on s.id = o.slot_id join events e on e.id = s.event_id
      where t.code = ${code} for update of t for share of o`;
    if (!t) return { outcome: "unknown" };
    if (t.status !== "paid" || t.event_status === "cancelled") return { outcome: "cancelled", guest: t.guest };
    if (t.slot_id !== slotId) return { outcome: "wrong-date", title: t.title, startsAt: t.starts_at.toISOString() };
    const [more] = await tx<{ ticket: string; section: string; by: string | null; of: number; others: string[] }[]>`
      select i.name as ticket, coalesce(k.rules->>'section', '') as section,
        array(select id from tickets where order_id = ${t.order_id} and id <> ${t.id} and checked_in_at is null order by position) as others, (select name from staff where id = ${t.checked_in_by}) as by,
        (select count(*) from tickets where order_id = ${t.order_id})::int as of
      from tickets x join order_items i on i.order_id = x.order_id and i.ticket_type_id = x.ticket_type_id join ticket_types k on k.id = x.ticket_type_id where x.id = ${t.id}`;
    if (t.at) return { outcome: "used", guest: t.guest, ticket: more.ticket, at: t.at.toISOString(), secondsAgo: Math.max(0, t.ago), by: more.by ?? "" };
    await tx`update tickets set checked_in_at = clock_timestamp(), checked_in_by = ${staffId} where id = ${t.id}`;
    return { outcome: "enter", id: t.id, guest: t.guest, ticket: more.ticket, position: t.position, of: more.of, section: more.section, extras: addons(t.extras, t.donations), others: more.others };
  });
}

/** Lets people in by hand, or undoes it. Returns the tickets it changed: ones already so, cancelled or for another date stay as they are. */
export async function setArrived(staffId: string, slotId: string, ticketIds: string[], arrived: boolean): Promise<string[]> {
  return db().begin(async (tx) => {
    // Locked as in checkIn, and always in the same order, so two gates with one group can't block each other.
    const rows = await tx<{ id: string; order_id: string }[]>`
      select t.id, t.order_id from tickets t join orders o on o.id = t.order_id join event_slots s on s.id = o.slot_id join events e on e.id = s.event_id
      where t.id::text = any(${ticketIds}) and s.id::text = ${slotId} and o.status = 'paid' and e.status <> 'cancelled' and (t.checked_in_at is null) = ${arrived}
      order by t.id for update of t for share of o`;
    const ids = rows.map((r) => r.id);
    const people = await setListed(tx, staffId, slotId, ticketIds, arrived);
    if (!ids.length) return people;
    await tx`update tickets set checked_in_at = ${arrived ? tx`clock_timestamp()` : null}, checked_in_by = ${arrived ? staffId : null} where id = any(${ids})`;
    // An entry says who and when on the ticket itself; undoing wipes that, so it is written down.
    if (!arrived) for (const target of new Set(rows.map((r) => r.order_id)))
      await tx`insert into audit_log ${tx({ staff_id: staffId, action: "ticket.undo", target, detail: tx.json({ tickets: rows.filter((r) => r.order_id === target).length }) })}`;
    return [...ids, ...people];
  });
}

/** The same for people on guest lists, who have no ticket: each is `list:<guest>:<place>`. */
async function setListed(tx: TransactionSql, staffId: string, slotId: string, ids: string[], arrived: boolean): Promise<string[]> {
  const who = ids.map((id) => /^list:([0-9a-f-]{36}):(\d{1,2})$/.exec(id)).filter((m) => m !== null);
  if (!who.length) return [];
  const asked = tx`unnest(${who.map((m) => m[1])}::text[], ${who.map((m) => Number(m[2]))}::int[]) as a (guest, place)`;
  const rows = arrived
    ? await tx<{ guest_id: string; place: number }[]>`
        insert into list_entries (guest_id, slot_id, place, staff_id)
        select distinct g.id, s.id, a.place, ${staffId}::uuid from ${asked} join list_guests g on g.id::text = a.guest join guest_lists l on l.id = g.list_id
          join event_slots s on s.event_id = l.event_id join events e on e.id = s.event_id
        where s.id::text = ${slotId} and e.status <> 'cancelled' and a.place between 1 and 1 + g.plus order by g.id, a.place
        on conflict do nothing returning guest_id, place`
    : await tx<{ guest_id: string; place: number }[]>`
        delete from list_entries x using ${asked} where x.slot_id::text = ${slotId} and x.guest_id::text = a.guest and x.place = a.place returning x.guest_id, x.place`;
  if (!arrived) for (const target of new Set(rows.map((r) => r.guest_id)))
    await tx`insert into audit_log ${tx({ staff_id: staffId, action: "guest.undo", target, detail: tx.json({ people: rows.filter((r) => r.guest_id === target).length }) })}`;
  return rows.map((r) => `list:${r.guest_id}:${r.place}`);
}

export type GateGuest = {
  id: string; code: string; /** The guest list they are on, instead of a booking. */ list: string; name: string; extras: Extra[]; answers: { question: string; value: string }[];
  tickets: { id: string; name: string; section: string; position: number; at: string | null }[];
};
const MOST = 50;

/** Paid bookings and guest lists for a date, by name. `search` looks in the name, email, phone, reference and list; the gate is never sent the email or phone. */
export async function findGuests(slotId: string, search: string): Promise<{ guests: GateGuest[]; more: boolean }> {
  const typed = search.trim().toLowerCase();
  const q = /^[+\d][\d\s()+-]*$/.test(typed) ? typed.replace(/\D/g, "") : typed; // a phone number, however it is spaced
  const rows = await db()<(Omit<GateGuest, "extras" | "list"> & { extras: (Extra & { id: string })[]; donations: { id: string }[] | null })[]>`
    select o.id, o.code, o.name, o.extras, o.answers, e.settings->'donations' as donations,
      json_agg(json_build_object('id', t.id, 'name', i.name, 'section', coalesce(k.rules->>'section', ''), 'position', t.position, 'at', t.checked_in_at) order by t.position) as tickets
    from orders o join event_slots s on s.id = o.slot_id join events e on e.id = s.event_id
      join tickets t on t.order_id = o.id join ticket_types k on k.id = t.ticket_type_id join order_items i on i.order_id = o.id and i.ticket_type_id = k.id
    where s.id::text = ${slotId} and o.status = 'paid' and e.status <> 'cancelled'
      and position(${q} in lower(concat_ws(' ', o.code, o.name, o.email, regexp_replace(o.phone, '\\D', '', 'g')))) > 0
    group by o.id, e.id order by lower(o.name), o.id limit ${MOST + 1}`;
  const listed = await db()<Pick<GateGuest, "id" | "name" | "list" | "tickets">[]>`
    select g.id, g.name, l.name as list, (select json_agg(json_build_object('id', 'list:' || g.id || ':' || n, 'name', case n when 1 then 'Guest' else 'Extra person' end,
      'section', '', 'position', n, 'at', x.at) order by n) from generate_series(1, 1 + g.plus) n left join list_entries x on x.guest_id = g.id and x.slot_id = s.id and x.place = n) as tickets
    from event_slots s join events e on e.id = s.event_id join guest_lists l on l.event_id = e.id join list_guests g on g.list_id = l.id
    where s.id::text = ${slotId} and e.status <> 'cancelled' and position(${typed} in lower(concat_ws(' ', g.name, g.email, l.name))) > 0
    order by lower(g.name), g.id limit ${MOST + 1}`;
  const all = [
    ...rows.map(({ donations, extras, answers, ...g }): GateGuest => ({ ...g, list: "", extras: addons(extras, donations), answers: answers.map(({ question, value }) => ({ question, value })) })),
    ...listed.map((g): GateGuest => ({ ...g, code: "", extras: [], answers: [] })),
  ].sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
  return { more: all.length > MOST, guests: all.slice(0, MOST) };
}
