/** What the team can do from the dashboard. Callers check who is signed in; every change is written to audit_log. */
import { randomBytes } from "node:crypto";
import postgres, { type TransactionSql } from "postgres";
import type { z } from "zod";
import { hashPassword } from "./auth.ts";
import { db } from "./db.ts";
import { usage } from "./events.ts";
import { OrderError } from "./orders.ts";
import { EventInputSchema, SlotInputSchema, StaffInputSchema, TicketTypeInputSchema, type Role, type TicketType } from "./rules.ts";

function read<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new OrderError(parsed.error.issues[0]?.message ?? "Please check the form.");
  return parsed.data;
}

/** Runs a change and its audit entry together, and turns the database's refusals into plain words. */
async function change<T>(staffId: string, action: string, target: string, detail: object | null, run: (tx: TransactionSql) => Promise<T>): Promise<T> {
  try {
    return await db().begin(async (tx) => {
      const result = await run(tx);
      await tx`insert into audit_log ${tx({ staff_id: staffId, action, target, detail: detail && tx.json(JSON.parse(JSON.stringify(detail))) })}`;
      return result;
    }) as T;
  } catch (e) {
    if (e instanceof postgres.PostgresError && e.code === "23503") throw new OrderError("This has bookings, so it can't be deleted.");
    if (e instanceof postgres.PostgresError && e.code === "23505") throw new OrderError("That already exists.");
    throw e;
  }
}
const found = (rows: ArrayLike<unknown>) => {
  if (!rows.length) throw new OrderError("That no longer exists, or has changed. Please refresh the page.");
};

// ---- Events

export type Photo = { bytes: Uint8Array } | null;

/** The type comes from the file's first bytes, never from its name: only real photos are ever served. */
function photoType(b: Uint8Array): string {
  const ascii = (from: number, to: number) => String.fromCharCode(...b.slice(from, to));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (ascii(1, 4) === "PNG" && b[0] === 0x89) return "image/png";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  throw new OrderError("The photo must be a JPEG, PNG or WebP file.");
}
export const MAX_PHOTO = 5 * 1024 * 1024;

async function savePhoto(tx: TransactionSql, photo: Photo) {
  if (!photo) return {};
  if (photo.bytes.length > MAX_PHOTO) throw new OrderError("The photo must be smaller than 5 MB.");
  const [{ id }] = await tx<{ id: string }[]>`insert into images ${tx({ type: photoType(photo.bytes), bytes: photo.bytes })} returning id`;
  return { image_id: id };
}

const columns = ({ imageAlt, duration, ...rest }: z.output<typeof EventInputSchema>) => ({ ...rest, duration: duration || null, image_alt: imageAlt });

/** Returns the new event's id, made from its title; it is also its web address, so it never changes. */
export async function createEvent(staffId: string, input: unknown, photo: Photo): Promise<string> {
  const event = read(EventInputSchema, input);
  const base = event.title.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "event";
  const [{ taken }] = await db()<{ taken: boolean }[]>`select exists (select 1 from events where id = ${base}) as taken`;
  const id = taken ? `${base}-${randomBytes(2).toString("hex")}` : base;
  return change(staffId, "event.create", id, { title: event.title }, async (tx) => {
    await tx`insert into events ${tx({ id, ...columns(event), ...(await savePhoto(tx, photo)) })}`;
    return id;
  });
}

export async function updateEvent(staffId: string, id: string, input: unknown, photo: Photo) {
  const event = read(EventInputSchema, input);
  await change(staffId, "event.update", id, event, async (tx) => {
    const [old] = await tx<{ image: string | null }[]>`select image_id as image from events where id = ${id} for update`;
    found(old ? [old] : []);
    await tx`update events set ${tx({ ...columns(event), ...(await savePhoto(tx, photo)) })} where id = ${id}`;
    if (photo && old.image) await tx`delete from images where id = ${old.image}`;
  });
}

export async function publishEvent(staffId: string, id: string) {
  await change(staffId, "event.publish", id, null, async (tx) => {
    const [e] = await tx<{ photo: boolean; slots: boolean; types: boolean }[]>`
      select image_id is not null as photo,
        exists (select 1 from event_slots where event_id = e.id and starts_at > now()) as slots,
        exists (select 1 from ticket_types where event_id = e.id) as types
      from events e where id = ${id} and status = 'draft' for update`;
    found(e ? [e] : []);
    const missing = [!e.photo && "a photo", !e.slots && "a date still to come", !e.types && "a ticket type"].filter(Boolean);
    if (missing.length) throw new OrderError(`Before publishing, add ${missing.join(" and ")}.`);
    await tx`update events set status = 'published' where id = ${id}`;
  });
}

/** Takes the event off sale and off the websites. Tickets already sold stay valid. */
export async function unpublishEvent(staffId: string, id: string) {
  await change(staffId, "event.unpublish", id, null, async (tx) =>
    found(await tx`update events set status = 'draft' where id = ${id} and status = 'published' returning id`));
}

/** For good: every paid booking becomes due a refund, and its tickets stop working. */
export async function cancelEvent(staffId: string, id: string) {
  await change(staffId, "event.cancel", id, null, async (tx) => {
    // Slots first, as confirmPayment does: a payment landing now either gets counted here or sees the cancellation.
    await tx`select 1 from event_slots where event_id = ${id} order by id for update`;
    found(await tx`update events set status = 'cancelled' where id = ${id} and status <> 'cancelled' returning id`);
    await tx`update orders set status = 'refund_due' where status = 'paid' and slot_id in (select id from event_slots where event_id = ${id})`;
  });
}

// ---- Dates and tickets

export async function addSlot(staffId: string, eventId: string, input: unknown) {
  const slot = read(SlotInputSchema, input);
  await change(staffId, "slot.add", eventId, slot, (tx) =>
    tx`insert into event_slots ${tx({ event_id: eventId, starts_at: slot.startsAt, capacity: slot.capacity })}`);
}

export async function setCapacity(staffId: string, slotId: string, input: unknown) {
  const { capacity } = read(SlotInputSchema.pick({ capacity: true }), input);
  await change(staffId, "slot.capacity", slotId, { capacity }, async (tx) => {
    found(await tx`select 1 from event_slots where id = ${slotId} for update`); // the lock placeOrder takes
    const taken = (await usage(tx, [slotId])).reduce((n, u) => n + u.people, 0);
    if (capacity < taken) throw new OrderError(`${taken} places are already booked or being paid for, so capacity can't go below that.`);
    await tx`update event_slots set capacity = ${capacity} where id = ${slotId}`;
  });
}

/** A published event must keep something to sell. */
async function keepOne(tx: TransactionSql, eventId: string, table: "event_slots" | "ticket_types") {
  const [{ bare }] = await tx<{ bare: boolean }[]>`
    select status = 'published' and not exists (select 1 from ${tx(table)} where event_id = ${eventId}) as bare from events where id = ${eventId}`;
  if (bare) throw new OrderError("A published event needs at least one. Add another first, or take the event off sale.");
}

export async function deleteSlot(staffId: string, slotId: string) {
  await change(staffId, "slot.delete", slotId, null, async (tx) => {
    const rows = await tx<{ eventId: string }[]>`delete from event_slots where id = ${slotId} returning event_id as "eventId"`;
    found(rows);
    await keepOne(tx, rows[0].eventId, "event_slots");
  });
}

export async function addTicketType(staffId: string, eventId: string, input: unknown) {
  const type = read(TicketTypeInputSchema, input);
  await change(staffId, "ticket.add", eventId, type, async (tx) =>
    tx`insert into ticket_types ${tx({ ...type, event_id: eventId })}`);
}

/** Bookings already made keep the name and price they were bought at. */
export async function updateTicketType(staffId: string, id: string, input: unknown) {
  const type = read(TicketTypeInputSchema, input);
  await change(staffId, "ticket.update", id, type, async (tx) =>
    found(await tx`update ticket_types set ${tx(type)} where id = ${id} returning id`));
}

export async function deleteTicketType(staffId: string, id: string) {
  await change(staffId, "ticket.delete", id, null, async (tx) => {
    const rows = await tx<{ eventId: string }[]>`delete from ticket_types where id = ${id} returning event_id as "eventId"`;
    found(rows);
    await keepOne(tx, rows[0].eventId, "ticket_types");
  });
}

// ---- Bookings

/** The guest's places go back on sale and their tickets stop working. */
export async function cancelBooking(staffId: string, orderId: string) {
  await change(staffId, "booking.cancel", orderId, null, async (tx) =>
    found(await tx`update orders set status = 'refund_due' where id = ${orderId} and status = 'paid' returning id`));
}

/** After the money has been sent back in the payment provider's own dashboard. */
export async function markRefunded(staffId: string, orderId: string) {
  await change(staffId, "booking.refunded", orderId, null, async (tx) =>
    found(await tx`update orders set status = 'refunded' where id = ${orderId} and status = 'refund_due' returning id`));
}

export type EventSummary = { id: string; title: string; status: "draft" | "published" | "cancelled"; nextDate: Date | null; capacity: number; sold: number; revenue: number; refundsDue: number };

/** Sold is in people. Revenue counts paid bookings only, never held or refunded ones. */
export async function listEvents(): Promise<EventSummary[]> {
  return db()<EventSummary[]>`
    select e.id, e.title, e.status, s."nextDate", coalesce(s.capacity, 0)::int as capacity, coalesce(p.people, 0)::int as sold,
      coalesce(o.revenue, 0)::float8 as revenue, coalesce(o.due, 0)::int as "refundsDue"
    from events e
    left join lateral (select min(starts_at) filter (where starts_at > now()) as "nextDate", sum(capacity) as capacity from event_slots where event_id = e.id) s on true
    left join lateral (
      select sum(o.total) filter (where o.status = 'paid') as revenue, count(*) filter (where o.status = 'refund_due') as due
      from orders o join event_slots x on x.id = o.slot_id where x.event_id = e.id) o on true
    left join lateral (
      select sum(i.count * i.admits) as people from orders o join event_slots x on x.id = o.slot_id join order_items i on i.order_id = o.id
      where x.event_id = e.id and o.status = 'paid') p on true
    order by (e.status = 'cancelled'), s."nextDate" nulls last, e.created_at desc`;
}

export type EventAdmin = {
  id: string; title: string; status: EventSummary["status"]; category: string; venue: string; duration: string | null;
  description: string; about: string; imageId: string | null; imageAlt: string;
  slots: { id: string; startsAt: Date; capacity: number; sold: number; arrived: number; held: number; revenue: number }[];
  ticketTypes: (TicketType & { sold: number; revenue: number })[];
};

export async function getEventAdmin(id: string): Promise<EventAdmin | undefined> {
  const sql = db();
  const [event] = await sql<EventAdmin[]>`
    select id, title, status, category, venue, duration, description, about, image_id as "imageId", image_alt as "imageAlt" from events where id = ${id}`;
  if (!event) return undefined;
  const [slots, ticketTypes] = await Promise.all([
    sql<EventAdmin["slots"]>`
      select s.id, s.starts_at as "startsAt", s.capacity,
        coalesce(sum(i.count * i.admits) filter (where o.status = 'paid'), 0)::int as sold,
        (select count(t.checked_in_at) from tickets t join orders p on p.id = t.order_id where p.slot_id = s.id and p.status = 'paid')::int as arrived,
        coalesce(sum(i.count * i.admits) filter (where o.status = 'pending'), 0)::int as held,
        coalesce(sum(i.count * i.price) filter (where o.status = 'paid'), 0)::float8 as revenue
      from event_slots s
      left join orders o on o.slot_id = s.id and (o.status = 'paid' or (o.status = 'pending' and o.hold_expires_at > now()))
      left join order_items i on i.order_id = o.id
      where s.event_id = ${id} group by s.id order by s.starts_at`,
    sql<EventAdmin["ticketTypes"]>`
      select t.id, t.name, t.description, t.price, t.admits, t.quantity,
        coalesce(sum(i.count) filter (where o.status = 'paid'), 0)::int as sold,
        coalesce(sum(i.count * i.price) filter (where o.status = 'paid'), 0)::float8 as revenue
      from ticket_types t
      left join order_items i on i.ticket_type_id = t.id left join orders o on o.id = i.order_id
      where t.event_id = ${id} group by t.id order by t.position, t.name`,
  ]);
  return { ...event, slots: [...slots], ticketTypes: [...ticketTypes] };
}

export type Booking = {
  id: string; code: string; status: "paid" | "refund_due" | "refunded"; name: string; email: string; phone: string;
  total: number; people: number; arrived: number; startsAt: Date; paidAt: Date; tickets: string; paymentId: string;
};

/** Bookings that were paid for, newest first. `search` looks in the reference, name, email and phone. */
export async function listBookings(eventId: string, search = "", limit = 100_000): Promise<Booking[]> {
  const q = search.trim().toLowerCase();
  return db()<Booking[]>`
    select o.id, o.code, o.status, o.name, o.email, o.phone, o.total, s.starts_at as "startsAt", o.paid_at as "paidAt", o.provider_payment_id as "paymentId",
      sum(i.count * i.admits)::int as people, (select count(checked_in_at) from tickets where order_id = o.id)::int as arrived, string_agg(i.name || ' × ' || i.count, ', ' order by i.name) as tickets
    from orders o join event_slots s on s.id = o.slot_id join order_items i on i.order_id = o.id
    where s.event_id = ${eventId} and o.status in ('paid', 'refund_due', 'refunded')
      and position(${q} in lower(concat_ws(' ', o.code, o.name, o.email, o.phone))) > 0
    group by o.id, s.starts_at order by o.paid_at desc limit ${limit}`;
}

// ---- Staff

export type StaffRow = { id: string; name: string; email: string; role: Role; active: boolean };
export async function listStaff(): Promise<StaffRow[]> {
  return db()<StaffRow[]>`select id, name, email, role, active from staff order by active desc, name`;
}

/** Returns a first password, shown once, for the person to change after signing in. */
export async function addStaff(byId: string | null, input: unknown): Promise<string> {
  const person = read(StaffInputSchema, input);
  const password = randomBytes(12).toString("base64url");
  const password_hash = await hashPassword(password);
  await db().begin(async (tx) => {
    const added = await tx`insert into staff ${tx({ ...person, password_hash })} on conflict (email) do nothing returning id`;
    if (!added.length) throw new OrderError("Someone already has that email.");
    await tx`insert into audit_log ${tx({ staff_id: byId, action: "staff.add", target: person.email, detail: tx.json({ role: person.role }) })}`;
  });
  return password;
}

/** Closing an account signs the person out at once. */
export async function setStaffActive(byId: string, id: string, active: boolean) {
  if (byId === id) throw new OrderError("You can't close your own account.");
  await change(byId, active ? "staff.reopen" : "staff.close", id, null, async (tx) => {
    found(await tx`update staff set active = ${active} where id = ${id} returning id`);
    if (!active) await tx`delete from sessions where staff_id = ${id}`;
  });
}
