import { randomBytes } from "node:crypto";
import type { TransactionSql } from "postgres";
import { db } from "./db.ts";
import { passFor } from "./access.ts";
import { extrasUsed, promosLeft, usage } from "./events.ts";
import { AnswersSchema, asked, indiaNow, priceCart, readAnswers, saleState, SettingsSchema, TicketRulesSchema, type Answer, type Settings, type Sums } from "./offer.ts";
import { OrderRequestSchema, type Buyer } from "./rules.ts";

/** A refusal whose message can be shown to the guest. */
export class OrderError extends Error {}

export type Provider = "test" | "razorpay" | "free"; // free: nothing to pay
type Item = { ticketTypeId: string; name: string; price: number; admits: number; count: number };

// No I, L, O or U: a code can be read out and typed at the gate. 32 letters, so 5 random bits each.
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const randomCode = (length: number) => Array.from(randomBytes(length), (b) => ALPHABET[b & 31]).join("");

/** Do these items fit on the slot? The caller must hold the slot's row lock, or two guests could both get a yes. */
async function fits(tx: TransactionSql, slotId: string, items: Item[], extras: Sums["extras"]): Promise<boolean> {
  const [slot] = await tx<{ capacity: number; settings: unknown; eventId: string }[]>`select s.capacity, e.settings, e.id as "eventId" from event_slots s join events e on e.id = s.event_id where s.id = ${slotId}`;
  const used = await usage(tx, [slotId]);
  const people = [...used.map((u) => u.people), ...items.map((i) => i.count * i.admits)].reduce((a, b) => a + b, 0);
  if (people > slot.capacity) return false;
  const { addons } = SettingsSchema.parse(slot.settings);
  if (extras.length) {
    const gone = await extrasUsed(tx, [slotId]);
    if (extras.some((x) => { const a = addons.find((y) => y.id === x.id); return a && (gone.find((g) => g.id === x.id)?.count ?? 0) + x.count > a.quantity; })) return false;
  }
  const types = (await tx<{ id: string; quantity: number | null; admits: number; rules: unknown }[]>`
    select id, quantity, admits, rules from ticket_types where event_id = ${slot.eventId}`).map((t) => ({ ...t, rules: TicketRulesSchema.parse(t.rules) }));
  return items.every((item) => {
    const type = types.find((t) => t.id === item.ticketTypeId);
    if (type && type.quantity !== null && (used.find((u) => u.typeId === type.id)?.count ?? 0) + item.count > type.quantity) return false;
    if (!type?.rules.section || type.rules.places === null) return true;
    const mates = types.filter((t) => t.rules.section === type.rules.section).map((t) => t.id);
    const inSection = used.filter((u) => mates.includes(u.typeId)).reduce((n, u) => n + u.people, 0) + items.filter((x) => mates.includes(x.ticketTypeId)).reduce((n, x) => n + x.count * x.admits, 0);
    return inSection <= type.rules.places;
  });
}

/**
 * Checks the request, prices it from the database and holds the places while the guest pays. `pass` opens an event kept
 * behind a password. A booking that comes to nothing is confirmed right here.
 */
export async function placeOrder(request: unknown, provider: Provider, pass = ""): Promise<{ id: string; token: string; code: string; total: number }> {
  const parsed = OrderRequestSchema.safeParse(request);
  if (!parsed.success) throw new OrderError(parsed.error.issues[0]?.message ?? "Please check your booking and try again.");
  const { slotId, items: wanted, buyer, extras: chosen, code: promoCode, answers: given } = parsed.data;
  const now = indiaNow();

  const placed = await db().begin(async (tx) => {
    // The lock makes bookings for one slot take turns, which is what stops overselling.
    const [slot] = await tx<{ eventId: string; startsAt: Date; settings: unknown }[]>`
      select s.event_id as "eventId", s.starts_at as "startsAt", e.settings from event_slots s join events e on e.id = s.event_id
      where s.id = ${slotId} and e.status = 'published' and (e.goes_live_at is null or e.goes_live_at <= now()) and s.starts_at > now() for update of s`;
    if (!slot) throw new OrderError("This date can no longer be booked.");

    const settings = SettingsSchema.parse(slot.settings);
    if (settings.access === "password" && pass !== passFor(settings.password)) throw new OrderError("Enter the event password first.");
    // Discounts with a limit are counted over every date, so those bookings take turns for the whole event.
    if (settings.promos.some((p) => p.limit !== null)) await tx`select 1 from events where id = ${slot.eventId} for update`;

    const promo = promoCode ? settings.promos.find((p) => p.kind === "code" && p.name.toUpperCase() === promoCode.trim().toUpperCase()) : undefined;
    const left = await promosLeft(tx, slot.eventId, settings.promos);
    if (promoCode && (!promo || saleState(promo, now) !== "live" || left[promo.id] === 0)) throw new OrderError("This code can't be used any more. Remove it and try again.");

    const types = (await tx<{ ticketTypeId: string; name: string; price: number; admits: number; rules: unknown }[]>`
      select id as "ticketTypeId", name, price, admits, rules from ticket_types
      where event_id = ${slot.eventId} and id = any(${wanted.map((i) => i.ticketTypeId)}::uuid[]) order by position, name`)
      .map((t) => ({ ...t, id: t.ticketTypeId, rules: TicketRulesSchema.parse(t.rules), ...wanted.find((w) => w.ticketTypeId === t.ticketTypeId)! }));
    if (types.length !== wanted.length || types.some((t) => saleState(t.rules, now) !== "live" || (t.rules.hidden && !promo?.reveal))) throw new OrderError("One of these tickets is no longer on sale.");
    for (const t of types) if (t.count < t.rules.min || t.count > t.rules.max) throw new OrderError(`${t.name}: choose from ${t.rules.min} to ${t.rules.max}.`);

    const keys = types.map((t) => t.rules.key);
    if (new Set(chosen.map((c) => c.id)).size !== chosen.length) throw new OrderError("Please check your add-ons and try again.");
    for (const c of chosen) {
      const x = settings.addons.find((a) => a.id === c.id) ?? settings.donations.find((d) => d.id === c.id);
      if (!x || saleState(x, now) !== "live" || ("needs" in x && x.needs && !keys.includes(x.needs))) throw new OrderError("One of these add-ons is no longer available.");
      if ("min" in x && (c.count < x.min || c.count > x.max)) throw new OrderError(`${x.name}: choose from ${x.min} to ${x.max}.`);
    }
    const answers = readAnswers(asked(settings, types.map((t) => ({ key: t.rules.key, count: t.count })), "before"), given);
    if (typeof answers === "string") throw new OrderError(answers);

    const sums = priceCart(types, chosen, settings, promoCode, now, left);
    const items = types.map((t, i) => ({ ticketTypeId: t.id, name: t.name, price: sums.lines[i].price, admits: t.admits, count: t.count, discount: sums.lines[i].discount }));
    if (!(await fits(tx, slotId, items, sums.extras))) throw new OrderError("Sorry, there aren't enough left. Please choose fewer, or another date.");

    const { total, fee, extras } = sums;
    if (total > 0 && total < 100) throw new OrderError("The smallest payment is ₹1. Please add a little more.");
    const promos = [...new Set(sums.lines.map((l) => l.promo).filter(Boolean))].map((id) => ({ id, tickets: types.reduce((n, t, i) => n + (sums.lines[i].promo === id ? t.count : 0), 0) }));
    const order = { code: `TVR-${randomCode(8)}`, token: randomBytes(24).toString("base64url"), total };
    const [{ id }] = await tx<{ id: string }[]>`
      insert into orders ${tx({
        ...order, ...buyer, slot_id: slotId, provider: total === 0 ? "free" : provider, fee, hold_expires_at: new Date(Date.now() + settings.minutes * 60_000),
        extras: tx.json(extras), promos: tx.json(promos), answers: tx.json(answers),
      })}
      returning id`;
    await tx`insert into order_items ${tx(
      items.map((i) => ({ order_id: id, ticket_type_id: i.ticketTypeId, name: i.name, price: i.price, admits: i.admits, count: i.count, discount: i.discount })),
    )}`;
    return { id, ...order };
  });
  if (placed.total === 0) {
    await setProviderOrder(placed.id, `free_${placed.id}`);
    await confirmPayment({ provider: "free", providerOrderId: `free_${placed.id}`, paymentId: `free_${placed.id}`, amount: 0 });
  }
  return placed;
}

/** What is asked after the booking, and changes to it later when the event allows that. */
export async function answerQuestions(token: string, input: unknown) {
  const given = AnswersSchema.safeParse(input);
  if (!given.success) throw new OrderError("Please check your answers and try again.");
  await db().begin(async (tx) => {
    const [o] = await tx<{ id: string; answers: Answer[]; settings: unknown }[]>`
      select o.id, o.answers, e.settings from orders o join event_slots s on s.id = o.slot_id join events e on e.id = s.event_id
      where o.token = ${token} and o.status = 'paid' and s.starts_at > now() for update of o`;
    if (!o) throw new OrderError("This booking can no longer be changed.");
    const settings = SettingsSchema.parse(o.settings);
    const types = await tx<{ key: string; count: number }[]>`
      select coalesce(t.rules->>'key', '') as key, i.count from order_items i join ticket_types t on t.id = i.ticket_type_id where i.order_id = ${o.id}`;
    const after = asked(settings, types, "after");
    const mine = (a: Answer) => after.some((x) => x.q.id === a.id);
    if (!settings.canEdit && o.answers.some(mine)) throw new OrderError("These answers were already sent.");
    const answers = readAnswers(after, given.data);
    if (typeof answers === "string") throw new OrderError(answers);
    await tx`update orders set answers = ${tx.json([...o.answers.filter((a) => !mine(a)), ...answers])} where id = ${o.id}`;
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
    const [order] = await tx<{ extras: Sums["extras"]; id: string; status: string; total: number; live: boolean; paymentId: string | null; eventStatus: string }[]>`
      select o.id, o.status, o.total, o.extras, o.hold_expires_at > clock_timestamp() as live, o.provider_payment_id as "paymentId", e.status as "eventStatus"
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
    const status = order.eventStatus !== "cancelled" && (held || (await fits(tx, found.slotId, items, order.extras))) ? "paid" : "refund_due";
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
  extras: Sums["extras"];
  discount: number;
  fee: number;
  tickets: { code: string; name: string; position: number }[];
  answers: Answer[];
  /** For a paid booking only: what the event says once booked. */
  after: Pick<Settings, "link" | "done" | "formNote" | "refundDays" | "gstin" | "organizer"> & { notes: { name: string; note: string }[]; questions: ReturnType<typeof asked>; canAnswer: boolean };
};

/** An order by the secret in its address. */
export async function getOrder(token: string): Promise<OrderView | undefined> {
  const sql = db();
  const [o] = await sql`
    select o.*, o.hold_expires_at <= now() as lapsed, s.starts_at, e.settings, e.id as event_id, e.title, e.venue, e.image_id, e.image_alt, e.status as event_status
    from orders o join event_slots s on s.id = o.slot_id join events e on e.id = s.event_id where o.token = ${token}`;
  if (!o) return undefined;
  const items = await sql<(OrderView["items"][number] & { discount: number; key: string; note: string })[]>`
    select i.name, i.price, i.count, i.discount, coalesce(t.rules->>'key', '') as key, coalesce(t.rules->>'note', '') as note
    from order_items i join ticket_types t on t.id = i.ticket_type_id where i.order_id = ${o.id} order by i.price`;
  const settings = SettingsSchema.parse(o.settings);
  const paid = o.status === "paid";
  const questions = paid ? asked(settings, items, "after") : [];
  const answered = (o.answers as Answer[]).some((a) => questions.some((x) => x.q.id === a.id));
  const extras = o.extras as Sums["extras"];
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
    items: items.map(({ name, price, count }) => ({ name, price, count })),
    extras,
    discount: items.reduce((n, i) => n + i.discount, 0),
    fee: o.fee,
    tickets: [...tickets],
    answers: o.answers,
    after: {
      link: paid ? settings.link : "", done: paid ? settings.done : "", formNote: settings.formNote, refundDays: settings.refundDays, gstin: settings.gstin, organizer: settings.organizer,
      notes: paid ? [...items.map((i) => ({ name: i.name, note: i.note })), ...extras.map((x) => ({ name: x.name, note: settings.addons.find((a) => a.id === x.id)?.note ?? "" }))].filter((x) => x.note) : [],
      questions, canAnswer: questions.length > 0 && o.starts_at > new Date() && (settings.canEdit || !answered),
    },
  };
}
