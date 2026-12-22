import { randomBytes } from "node:crypto";
import type { TransactionSql } from "postgres";
import { db } from "./db.ts";
import { usage } from "./events.ts";
import { HOLD_MINUTES, OrderRequestSchema, type Buyer } from "./rules.ts";

/** A refusal whose message can be shown to the guest. */
export class OrderError extends Error {}

export type Provider = "test" | "razorpay";
type Item = { ticketTypeId: string; name: string; price: number; admits: number; count: number };

// No I, L, O or U: a code can be read out and typed at the gate. 32 letters, so 5 random bits each.
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const randomCode = (length: number) => Array.from(randomBytes(length), (b) => ALPHABET[b & 31]).join("");

/** Do these items fit on the slot? The caller must hold the slot's row lock, or two guests could both get a yes. */
async function fits(tx: TransactionSql, slotId: string, items: Item[]): Promise<boolean> {
  const [slot] = await tx<{ capacity: number }[]>`select capacity from event_slots where id = ${slotId}`;
  const used = await usage(tx, [slotId]);
  const people = [...used.map((u) => u.people), ...items.map((i) => i.count * i.admits)].reduce((a, b) => a + b, 0);
  if (people > slot.capacity) return false;
  const limits = await tx<{ id: string; quantity: number | null }[]>`
    select id, quantity from ticket_types where id = any(${items.map((i) => i.ticketTypeId)}::uuid[])`;
  return items.every((item) => {
    const limit = limits.find((l) => l.id === item.ticketTypeId)?.quantity ?? null;
    return limit === null || (used.find((u) => u.typeId === item.ticketTypeId)?.count ?? 0) + item.count <= limit;
  });
}

/** Checks the request, prices it from the database and holds the places for HOLD_MINUTES. */
export async function placeOrder(request: unknown, provider: Provider): Promise<{ id: string; token: string; code: string; total: number }> {
  const parsed = OrderRequestSchema.safeParse(request);
  if (!parsed.success) throw new OrderError(parsed.error.issues[0]?.message ?? "Please check your booking and try again.");
  const { slotId, items: wanted, buyer } = parsed.data;

  return db().begin(async (tx) => {
    // The lock makes bookings for one slot take turns, which is what stops overselling.
    const [slot] = await tx<{ eventId: string }[]>`
      select s.event_id as "eventId" from event_slots s join events e on e.id = s.event_id
      where s.id = ${slotId} and e.status = 'published' and s.starts_at > now() for update of s`;
    if (!slot) throw new OrderError("This date can no longer be booked.");

    const types = await tx<Omit<Item, "count">[]>`
      select id as "ticketTypeId", name, price, admits from ticket_types
      where event_id = ${slot.eventId} and id = any(${wanted.map((i) => i.ticketTypeId)}::uuid[])`;
    if (types.length !== wanted.length) throw new OrderError("One of these tickets is no longer on sale.");
    const items = types.map((t) => ({ ...t, count: wanted.find((w) => w.ticketTypeId === t.ticketTypeId)!.count }));
    if (!(await fits(tx, slotId, items))) throw new OrderError("Sorry, there aren't enough tickets left. Please choose fewer, or another date.");

    const total = items.reduce((sum, i) => sum + i.price * i.count, 0);
    const order = { code: `TVR-${randomCode(8)}`, token: randomBytes(24).toString("base64url"), total };
    const [{ id }] = await tx<{ id: string }[]>`
      insert into orders ${tx({ ...order, ...buyer, slot_id: slotId, provider, hold_expires_at: new Date(Date.now() + HOLD_MINUTES * 60_000) })}
      returning id`;
    await tx`insert into order_items ${tx(
      items.map((i) => ({ order_id: id, ticket_type_id: i.ticketTypeId, name: i.name, price: i.price, admits: i.admits, count: i.count })),
    )}`;
    return { id, ...order };
  });
}

export async function setProviderOrder(orderId: string, providerOrderId: string) {
  await db()`update orders set provider_order_id = ${providerOrderId} where id = ${orderId}`;
}

/** Gives the places back when a guest leaves payment to change their tickets. */
export async function cancelOrder(token: string) {
  await db()`update orders set status = 'cancelled' where token = ${token} and status = 'pending'`;
}

/**
 * Records a payment the provider has confirmed, and issues the tickets. Safe to call twice for one payment.
 * A payment that arrives after the hold ran out still gets its tickets if there is room; if not, it is marked
 * refund_due. Returns undefined for an order that isn't ours.
 */
export async function confirmPayment(payment: { provider: Provider; providerOrderId: string; paymentId: string; amount: number }) {
  return db().begin(async (tx): Promise<"paid" | "refund_due" | "refunded" | undefined> => {
    const [found] = await tx<{ slotId: string }[]>`
      select slot_id as "slotId" from orders where provider = ${payment.provider} and provider_order_id = ${payment.providerOrderId}`;
    if (!found) return undefined;
    // Slot first, then order: the same order everywhere, so two payments can't deadlock.
    await tx`select 1 from event_slots where id = ${found.slotId} for update`;
    const [order] = await tx<{ id: string; status: string; total: number; live: boolean; paymentId: string | null; eventStatus: string }[]>`
      select o.id, o.status, o.total, o.hold_expires_at > clock_timestamp() as live, o.provider_payment_id as "paymentId", e.status as "eventStatus"
      from orders o join event_slots s on s.id = o.slot_id join events e on e.id = s.event_id
      where o.provider = ${payment.provider} and o.provider_order_id = ${payment.providerOrderId} for update of o`;
    if (order.paymentId) {
      if (order.paymentId !== payment.paymentId) console.error(`Order ${order.id} was paid twice: refund ${payment.paymentId}`);
      return order.status as "paid" | "refund_due" | "refunded";
    }
    if (payment.amount !== order.total) throw new Error(`Order ${order.id}: paid ${payment.amount}, expected ${order.total}`);

    const items = await tx<Item[]>`
      select ticket_type_id as "ticketTypeId", name, price, admits, count from order_items where order_id = ${order.id} order by name`;
    // A live hold already has its places; anything else has to fit again.
    const held = order.status === "pending" && order.live;
    const status = order.eventStatus !== "cancelled" && (held || (await fits(tx, found.slotId, items))) ? "paid" : "refund_due";
    await tx`update orders set status = ${status}, provider_payment_id = ${payment.paymentId}, paid_at = now() where id = ${order.id}`;
    if (status === "refund_due") {
      console.error(`Order ${order.id} needs a refund: ${payment.paymentId}`);
      return status;
    }
    const people = items.flatMap((i) => Array.from({ length: i.count * i.admits }, () => i.ticketTypeId));
    await tx`insert into tickets ${tx(
      people.map((ticket_type_id, n) => ({ order_id: order.id, ticket_type_id, code: randomCode(16), position: n + 1 })),
    )}`;
    return status;
  });
}

export type OrderView = {
  id: string;
  code: string;
  status: "pending" | "expired" | "paid" | "cancelled" | "refund_due" | "refunded";
  total: number;
  holdExpiresAt: string;
  provider: Provider;
  providerOrderId: string | null;
  buyer: Pick<Buyer, "name" | "email" | "phone">;
  event: { id: string; title: string; venue: string; imageSrc: string; imageAlt: string; startsAt: string; cancelled: boolean };
  items: { name: string; price: number; count: number }[];
  tickets: { code: string; name: string; position: number }[];
};

/** An order by the secret in its address. */
export async function getOrder(token: string): Promise<OrderView | undefined> {
  const sql = db();
  const [o] = await sql`
    select o.*, o.hold_expires_at <= now() as lapsed, s.starts_at, e.id as event_id, e.title, e.venue, e.image_id, e.image_alt, e.status as event_status
    from orders o join event_slots s on s.id = o.slot_id join events e on e.id = s.event_id where o.token = ${token}`;
  if (!o) return undefined;
  const items = await sql<OrderView["items"]>`select name, price, count from order_items where order_id = ${o.id} order by price`;
  const tickets = await sql<OrderView["tickets"]>`
    select t.code, t.position, i.name from tickets t
    join order_items i on i.order_id = t.order_id and i.ticket_type_id = t.ticket_type_id
    where t.order_id = ${o.id} order by t.position`;
  return {
    id: o.id,
    code: o.code,
    status: o.status === "pending" && o.lapsed ? "expired" : o.status,
    total: o.total,
    holdExpiresAt: o.hold_expires_at.toISOString(),
    provider: o.provider,
    providerOrderId: o.provider_order_id,
    buyer: { name: o.name, email: o.email, phone: o.phone },
    event: { id: o.event_id, title: o.title, venue: o.venue, imageSrc: `/photos/${o.image_id}`, imageAlt: o.image_alt, startsAt: o.starts_at.toISOString(), cancelled: o.event_status === "cancelled" },
    items: [...items],
    tickets: [...tickets],
  };
}
