import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { openEvent } from "../src/access.ts";
import { db } from "../src/db.ts";
import { getEvents, getPublicEvents, useCode } from "../src/events.ts";
import { indiaNow, type BuiltEvent } from "../src/offer.ts";
import { answerQuestions, confirmPayment, getOrder, placeOrder, setProviderOrder } from "../src/orders.ts";
import { checkIn, findGuests } from "../src/gate.ts";
import * as org from "../src/organizer.ts";

assert.match(process.env.DATABASE_URL ?? "", /_test$/, "Tests wipe the database: use one whose name ends in _test");
const sql = db();
const buyer = { name: "Test Guest", email: "guest@example.test", phone: "9000000000", address: "1 Test Road", city: "Hyderabad", state: "Telangana", postal: "500075" };
const photo = { bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2]) };
const local = (days: number) => new Date(Date.now() + days * 86_400_000 + 5.5 * 3_600_000).toISOString().slice(0, 16);
let me: string;

const ticket = (key: string, price: string, rules: object = {}, input: object = {}) => ({ id: null, input: { name: key, description: "", price, admits: "1", quantity: "50", ...input }, rules: { key, ...rules } });
type Made = { id: string; slot: string; slots: string[]; t: string[] };
async function make(tickets: BuiltEvent["tickets"], settings: BuiltEvent["settings"] = {}, more: Partial<BuiltEvent> = {}): Promise<Made> {
  const { id, tickets: t } = await org.saveBuiltEvent(me, {
    id: null, event: { title: "Show", category: "Music", venue: "Tavaro", duration: "", description: "Short", about: "Long", imageAlt: "A stage" },
    capacity: "100", startsAt: [local(3), local(4)], liveAt: "", tickets, settings, ...more,
  }, photo);
  const slots = (await sql<{ id: string }[]>`select id from event_slots where event_id = ${id} order by starts_at`).map((s) => s.id);
  return { id, slot: slots[0], slots, t };
}
const book = (e: Made, items: [number, number, number?][], more: object = {}, pass = "") =>
  placeOrder({ slotId: e.slot, items: items.map(([i, count, amount]) => ({ ticketTypeId: e.t[i], count, ...(amount !== undefined && { amount }) })), buyer, ...more }, "test", pass);

before(() => { console.error = () => {}; });
beforeEach(async () => {
  await sql`truncate events, event_slots, ticket_types, orders, order_items, tickets, images, staff, sessions, audit_log cascade`;
  await org.addStaff(null, { name: "Me", email: "me@tavaro.test", role: "admin" });
  [{ id: me }] = await sql<{ id: string }[]>`select id from staff`;
});
after(() => sql.end());

test("a free booking gets its tickets at once, and owes nothing when cancelled", async () => {
  const e = await make([ticket("free", "0")]);
  const o = await book(e, [[0, 2]]);
  const seen = (await getOrder(o.token))!;
  assert.deepEqual([o.total, seen.status, seen.tickets.length, seen.provider], [0, "paid", 2, "free"]);
  await org.cancelBooking(me, o.id);
  assert.equal((await getOrder(o.token))!.status, "cancelled");
});

test("a ticket is only sold in its own time, number and section", async () => {
  const e = await make([ticket("later", "100", { from: local(1) }), ticket("over", "100", { to: "2020-01-01T10:00" }), ticket("group", "100", { min: 3, max: 4 }), ticket("a", "100", { section: "Balcony", places: 5 }), ticket("b", "100", { section: "Balcony", places: 5 }, { admits: "2" })]);
  await assert.rejects(book(e, [[0, 1]]), /no longer on sale/);
  await assert.rejects(book(e, [[1, 1]]), /no longer on sale/);
  await assert.rejects(book(e, [[2, 2]]), /from 3 to 4/);
  await book(e, [[2, 3]]);
  await book(e, [[3, 3]]);
  await assert.rejects(book(e, [[4, 2]]), /aren't enough/);
  await book(e, [[4, 1]]);
});

test("a donation ticket takes the guest's amount, never less than its lowest", async () => {
  const e = await make([ticket("pay", "100", { donation: true })]);
  assert.equal((await book(e, [[0, 2, 25000]])).total, 50000);
  assert.equal((await book(e, [[0, 1, 1]])).total, 10000);
});

const promo = { id: "p", kind: "code" as const, name: "DIWALI20", unit: "percent" as const, off: 20, minTickets: 2, get: 2, pay: 1, limit: null, reveal: false, on: null };

test("the server works out discounts, add-ons, donations and the fee", async () => {
  const e = await make([ticket("a", "1000", { fee: true }), ticket("b", "500")], {
    promos: [{ ...promo, on: ["a"] }],
    addons: [{ id: "park", name: "Parking", description: "", note: "Gate 2", price: 20000, quantity: 3, min: 1, max: 3, needs: "a" }],
    donations: [{ id: "gift", name: "Trees", description: "", amount: 50000, fixed: true }],
  });
  const o = await book(e, [[0, 2], [1, 1]], { code: "diwali20", extras: [{ id: "park", count: 2 }, { id: "gift", count: 1, amount: 1 }] });
  // 1600 + 500 + 400 + 500, and 2.36% of all but the 500 ticket
  assert.equal(o.total, 300000 + Math.round(250000 * 0.0236));
  const seen = (await getOrder(o.token))!;
  assert.deepEqual([seen.discount, seen.fee, seen.extras.map((x) => x.count)], [40000, 5900, [2, 1]]);
  await assert.rejects(book(e, [[0, 1]], { extras: [{ id: "park", count: 2 }] }), /aren't enough/); // one left
  await assert.rejects(book(e, [[1, 1]], { extras: [{ id: "park", count: 1 }] }), /no longer available/); // needs ticket a
  await assert.rejects(book(e, [[0, 1]], { code: "NOPE" }), /code can't be used/);

  await setProviderOrder(o.id, "po");
  await confirmPayment({ provider: "test", providerOrderId: "po", paymentId: "pay", amount: o.total });
  const [listed] = await org.listEvents();
  assert.equal(listed.revenue, 300000); // the fee isn't ours
  assert.deepEqual((await getOrder(o.token))!.after.notes, [{ name: "Parking", note: "Gate 2" }]);
});

test("a limited code runs out over every date, and only a real code shows hidden tickets", async () => {
  const e = await make([ticket("open", "100"), ticket("vip", "900", { hidden: true })], { promos: [{ ...promo, off: 50, limit: 2, reveal: true }] });
  const [shown] = await getEvents(e.id);
  assert.deepEqual([shown.ticketTypes.map((t) => t.name), shown.settings.promos, shown.codes], [["open"], [], true]);
  assert.equal(await useCode(e.id, "GUESS"), undefined);
  assert.deepEqual((await useCode(e.id, "diwali20"))!.ticketTypes.map((t) => t.name), ["vip"]);
  await assert.rejects(book(e, [[1, 1]]), /no longer on sale/);
  assert.equal((await book(e, [[1, 2]], { code: "DIWALI20" })).total, 90000);
  await assert.rejects(placeOrder({ slotId: e.slots[1], items: [{ ticketTypeId: e.t[0], count: 1 }], buyer, code: "DIWALI20" }, "test"), /code can't be used/);
});

test("discounts for everyone: the best one only", async () => {
  const base = { ...promo, name: "", kind: "standard" as const, off: 10 };
  const e = await make([ticket("a", "1000")], { promos: [base, { ...base, id: "q", kind: "quantity", off: 50, minTickets: 3 }, { ...base, id: "x", kind: "bxgy", get: 4, pay: 3 }] });
  for (const [count, total] of [[1, 900], [2, 1800], [3, 2500], [4, 3000]]) assert.equal((await book(e, [[0, count]])).total, total * 100, `${count} tickets`);
});

test("private events stay out of the lists, and a password is needed to book", async () => {
  const link = await make([ticket("a", "100")], { access: "link" });
  const locked = await make([ticket("a", "100")], { access: "password", password: "moonlight" });
  assert.match(link.id, /^show-[0-9a-f]{16}$/);
  assert.deepEqual([(await getEvents()).length, (await getPublicEvents()).length, (await getEvents(link.id)).length], [0, 0, 1]);
  await book(link, [[0, 1]]);
  await assert.rejects(book(locked, [[0, 1]]), /password/);
  assert.equal(await openEvent(locked.id, "wrong"), undefined);
  const pass = (await openEvent(locked.id, "moonlight"))!;
  await book(locked, [[0, 1]], {}, pass);
  const [e] = await getEvents(locked.id);
  assert.deepEqual([e.pass, e.settings.password], [pass, ""]);
  assert.doesNotMatch(JSON.stringify(await sql`select detail from audit_log`), /moonlight/);
});

test("a scheduled event opens at its time", async () => {
  const e = await make([ticket("a", "100")], {}, { liveAt: local(1) });
  assert.deepEqual([(await getEvents(e.id)).length, (await getPublicEvents()).length], [0, 0]);
  await assert.rejects(book(e, [[0, 1]]), /no longer be booked/);
  assert.ok((await org.listEvents())[0].goesLiveAt);
  await sql`update events set goes_live_at = now() - interval '1 minute'`;
  await book(e, [[0, 1]]);
});

test("questions are asked before or after booking, and answers are checked", async () => {
  const q = { id: "food", text: "Food", kind: "one" as const, choices: ["Veg", "Jain"], required: true, when: "before" as const, to: null };
  const e = await make([ticket("a", "0")], { each: true, questions: [q, { ...q, id: "size", text: "Size", when: "after" }], link: "https://meet.example/x", done: "See you" });
  await assert.rejects(book(e, [[0, 2]], { answers: [{ id: "food", n: 0, value: "Veg" }] }), /Please answer: Food/);
  await assert.rejects(book(e, [[0, 1]], { answers: [{ id: "food", n: 0, value: "Beef" }] }), /from the list/);
  const o = await book(e, [[0, 2]], { answers: [{ id: "food", n: 0, value: "Veg" }, { id: "food", n: 1, value: "Jain" }] });
  const seen = (await getOrder(o.token))!;
  assert.deepEqual([seen.after.link, seen.after.done, seen.after.questions.length, seen.after.canAnswer], ["https://meet.example/x", "See you", 2, true]);
  const size = [{ id: "size", n: 0, value: "Veg" }, { id: "size", n: 1, value: "Veg" }];
  await answerQuestions(o.token, size);
  await assert.rejects(answerQuestions(o.token, size), /already sent/);
  assert.deepEqual((await org.listBookings(e.id))[0].answers.map((a) => a.value), ["Veg", "Jain", "Veg", "Veg"]);
  assert.equal((await getEvents(e.id))[0].settings.link, "");
});

test("the gate sees the section, add-ons and answers, but not donations", async () => {
  const addon = { id: "park", name: "Parking", description: "", note: "", price: 0, quantity: 5, min: 1, max: 5, needs: "", from: "", to: "" };
  const gift = { id: "gift", name: "Trees", description: "", amount: 100, fixed: true, from: "", to: "" };
  const question = { id: "diet", text: "Allergies?", kind: "short" as const, choices: [], required: false, when: "before" as const, to: null };
  const e = await make([ticket("table", "0", { section: "Balcony", places: 10 }, { admits: "2" })], { addons: [addon], donations: [gift], questions: [question] });
  const o = await book(e, [[0, 1]], { extras: [{ id: "park", count: 2 }, { id: "gift", count: 1 }], answers: [{ id: "diet", n: 0, value: "Peanuts" }] });
  await setProviderOrder(o.id, "po");
  await confirmPayment({ provider: "test", providerOrderId: "po", paymentId: "pay", amount: o.total });
  const entered = await checkIn(me, e.slot, (await getOrder(o.token))!.tickets[0].code);
  assert.ok(entered.outcome === "enter");
  assert.deepEqual([entered.section, entered.extras, entered.others.length], ["Balcony", [{ name: "Parking", count: 2 }], 1]);
  const { guests: [g] } = await findGuests(e.slot, "");
  assert.deepEqual([g.tickets[0].section, g.extras, g.answers], ["Balcony", entered.extras, [{ question: "Allergies?", value: "Peanuts" }]]);
});

test("guest lists go across the first time an event is published, and only then", async () => {
  const lists = [{ name: "Press", most: 5, guests: [{ name: "Asha", email: "", plus: 1 }] }, { name: "Artists", most: null, guests: [] }];
  const e = await make([ticket("free", "0")], {}, { lists });
  assert.deepEqual((await org.listGuestLists(e.id)).map((l) => [l.name, l.most, l.guests.map((g) => [g.name, g.plus])]), [["Press", 5, [["Asha", 1]]], ["Artists", null, []]]);
  await make([ticket("free", "0")], {}, { id: e.id, lists });
  assert.equal((await org.listGuestLists(e.id)).length, 2);
});

test("the clock is India's", () => assert.match(indiaNow(), /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/));
