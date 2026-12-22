import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { db } from "../src/db.ts";
import { getEvents } from "../src/events.ts";
import { cancelOrder, confirmPayment, getOrder, placeOrder, setProviderOrder, OrderError } from "../src/orders.ts";
import { handleWebhook, paymentProvider } from "../src/payments.ts";
import { maxCount } from "../src/rules.ts";

assert.match(process.env.DATABASE_URL ?? "", /_test$/, "Tests wipe the database: use one whose name ends in _test");
const sql = db();
let slot: string, single: string, couple: string;
const buyer = { name: "Test Guest", email: "guest@example.test", phone: "9000000000", address: "1 Test Road", city: "Hyderabad", state: "Telangana", postal: "500075" };
const request = (items: [string, number][], extra = {}) => ({ slotId: slot, items: items.map(([ticketTypeId, count]) => ({ ticketTypeId, count })), buyer, ...extra });

async function open(items: [string, number][]) {
  const order = await placeOrder(request(items), "test");
  await setProviderOrder(order.id, `po_${order.id}`);
  return { ...order, pay: (paymentId = `pay_${order.id}`, amount = order.total) => confirmPayment({ provider: "test", providerOrderId: `po_${order.id}`, paymentId, amount }) };
}
const lapse = (id: string) => sql`update orders set hold_expires_at = now() - interval '1 second' where id = ${id}`;

before(() => { console.error = () => {}; });
beforeEach(async () => {
  await sql`truncate events, event_slots, ticket_types, orders, order_items, tickets cascade`;
  await sql`insert into events (id, title, description, category, venue, image_alt, status) values ('e', 'E', '', 'c', 'v', '', 'published')`;
  [{ id: slot }] = await sql`insert into event_slots (event_id, starts_at, capacity) values ('e', now() + interval '1 day', 5) returning id` as any;
  [{ id: single }, { id: couple }] = await sql`insert into ticket_types (event_id, name, price, admits, quantity, position) values ('e', 'Single', 80000, 1, null, 1), ('e', 'Couple', 140000, 2, 1, 2) returning id` as any;
});
after(() => sql.end());

test("the server sets the price and one ticket is issued per person", async () => {
  const order = await open([[single, 1], [couple, 1]]);
  assert.equal(order.total, 220000);
  assert.equal(await order.pay(), "paid");
  const view = await getOrder(order.token);
  assert.equal(view?.tickets.length, 3);
  assert.equal(new Set(view?.tickets.map((t) => t.code)).size, 3);
});

test("a price sent by the browser is refused", async () => {
  await assert.rejects(placeOrder({ ...request([[single, 1]]), total: 1 }, "test"), OrderError);
});

test("many guests at once can never oversell", async () => {
  const results = await Promise.allSettled(Array.from({ length: 12 }, () => open([[single, 1]])));
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 5);
  assert.equal((await getEvents("e"))[0].slots[0].left, 0);
});

test("a ticket type's own quantity is respected", async () => {
  await open([[couple, 1]]);
  await assert.rejects(open([[couple, 1]]), OrderError);
  await open([[single, 1]]);
});

test("a lapsed or cancelled hold gives its places back", async () => {
  const first = await open([[single, 5]]);
  await assert.rejects(open([[single, 1]]), OrderError);
  await lapse(first.id);
  assert.equal((await getOrder(first.token))?.status, "expired");
  const second = await open([[single, 5]]);
  await cancelOrder(second.token);
  await open([[single, 5]]);
});

test("the same payment reported many times issues tickets once", async () => {
  const order = await open([[single, 2]]);
  assert.deepEqual(await Promise.all([order.pay(), order.pay(), order.pay()]), ["paid", "paid", "paid"]);
  assert.equal((await getOrder(order.token))?.tickets.length, 2);
});

test("a late payment gets tickets if there is room, a refund if not", async () => {
  const roomy = await open([[single, 1]]);
  await lapse(roomy.id);
  assert.equal(await roomy.pay(), "paid");
  const late = await open([[single, 4]]);
  await lapse(late.id);
  await open([[single, 4]]);
  assert.equal(await late.pay(), "refund_due");
  assert.equal((await getOrder(late.token))?.tickets.length, 0);
});

test("a paid order can't be cancelled, and a wrong amount issues nothing", async () => {
  const order = await open([[single, 1]]);
  await assert.rejects(order.pay("p", 100));
  assert.equal((await getOrder(order.token))?.status, "pending");
  await order.pay();
  await cancelOrder(order.token);
  assert.equal((await getOrder(order.token))?.status, "paid");
});

test("payment for a cancelled event is due a refund, and it takes no new bookings", async () => {
  const order = await open([[single, 1]]);
  await sql`update events set status = 'cancelled'`;
  assert.equal(await order.pay(), "refund_due");
  await assert.rejects(open([[single, 1]]), OrderError);
  assert.equal((await getEvents("e")).length, 0);
});

test("past dates, other events' tickets and too many tickets are refused", async () => {
  await assert.rejects(open([[single, 11]]), OrderError);
  await assert.rejects(open([["00000000-0000-4000-8000-000000000000", 1]]), OrderError);
  await sql`update event_slots set starts_at = now() - interval '1 minute'`;
  await assert.rejects(open([[single, 1]]), OrderError);
});

test("the cart's limits match the server's", async () => {
  const [e] = await getEvents("e");
  const [s, c] = e.ticketTypes;
  assert.equal(maxCount(s, e.ticketTypes, e.slots[0], {}), 5);
  assert.equal(maxCount(s, e.ticketTypes, e.slots[0], { [c.id]: 1 }), 3);
  assert.equal(maxCount(c, e.ticketTypes, e.slots[0], {}), 1);
});

test("only a webhook signed by Razorpay is believed", async () => {
  process.env.RAZORPAY_WEBHOOK_SECRET = "whsec";
  const order = await placeOrder(request([[single, 1]]), "razorpay");
  await setProviderOrder(order.id, "order_1");
  const body = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: "pay_1", order_id: "order_1", amount: 80000, currency: "INR", status: "captured" } } } });
  assert.equal(await handleWebhook(body, "00"), false);
  assert.equal((await getOrder(order.token))?.status, "pending");
  assert.equal(await handleWebhook(body, createHmac("sha256", "whsec").update(body).digest("hex")), true);
  assert.equal((await getOrder(order.token))?.status, "paid");
  delete process.env.RAZORPAY_WEBHOOK_SECRET;
});

test("production without payment keys takes no bookings", () => {
  const was = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  assert.equal(paymentProvider(), "off");
  process.env.NODE_ENV = was;
});
