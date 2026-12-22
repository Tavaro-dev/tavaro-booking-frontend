/** Letting people in. Callers check who is signed in. */
import { db } from "./db.ts";

export type GateSlot = { id: string; title: string; venue: string; startsAt: Date; today: boolean; arrived: number; sold: number };

/** Dates staff can scan for: from yesterday's (an event may run past midnight) on, soonest first. */
export async function listGateSlots(id?: string): Promise<GateSlot[]> {
  const sql = db();
  return sql<GateSlot[]>`
    select s.id, e.title, e.venue, s.starts_at as "startsAt",
      (s.starts_at at time zone 'Asia/Kolkata')::date = (now() at time zone 'Asia/Kolkata')::date as today,
      count(t.checked_in_at)::int as arrived, count(t.id)::int as sold
    from event_slots s join events e on e.id = s.event_id
    left join orders o on o.slot_id = s.id and o.status = 'paid' left join tickets t on t.order_id = o.id
    where e.status <> 'cancelled' and s.starts_at > now() - interval '1 day' ${id === undefined ? sql`` : sql`and s.id::text = ${id}`}
    group by s.id, e.id having e.status = 'published' or count(t.id) > 0
    order by s.starts_at, e.title`;
}

export type CheckIn =
  | { outcome: "enter"; guest: string; ticket: string; position: number; of: number }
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
        o.id as order_id, o.name as guest, o.status, o.slot_id, s.starts_at, e.title, e.status as event_status
      from tickets t join orders o on o.id = t.order_id join event_slots s on s.id = o.slot_id join events e on e.id = s.event_id
      where t.code = ${code} for update of t for share of o`;
    if (!t) return { outcome: "unknown" };
    if (t.status !== "paid" || t.event_status === "cancelled") return { outcome: "cancelled", guest: t.guest };
    if (t.slot_id !== slotId) return { outcome: "wrong-date", title: t.title, startsAt: t.starts_at.toISOString() };
    const [more] = await tx<{ ticket: string; by: string | null; of: number }[]>`
      select i.name as ticket, (select name from staff where id = ${t.checked_in_by}) as by,
        (select count(*) from tickets where order_id = ${t.order_id})::int as of
      from tickets x join order_items i on i.order_id = x.order_id and i.ticket_type_id = x.ticket_type_id where x.id = ${t.id}`;
    if (t.at) return { outcome: "used", guest: t.guest, ticket: more.ticket, at: t.at.toISOString(), secondsAgo: Math.max(0, t.ago), by: more.by ?? "" };
    await tx`update tickets set checked_in_at = clock_timestamp(), checked_in_by = ${staffId} where id = ${t.id}`;
    return { outcome: "enter", guest: t.guest, ticket: more.ticket, position: t.position, of: more.of };
  });
}
