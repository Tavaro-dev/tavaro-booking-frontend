import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { PHONE_PATTERN, BuiltTicketSchema, canWait, ListChangeSchema, maxCount, OrderRequestSchema, SlotInputSchema, ticketsLeft, type Slot, type TicketType } from "../src/rules.ts";
import { TicketRulesSchema } from "../src/offer.ts";

// Node wants the file name that Next's own bundler adds.
registerHooks({ resolve: (name, context, next) => next(/^next\/\w+$/.test(name) ? `${name}.js` : name, context) });

const ID = "01a2a91a-bc53-7799-b8fa-99b4651118cf", OTHER = "01a2a91a-bc53-7799-b8fa-99b4651118d0";
const buyer = { name: "Asha", email: "asha@x.in", phone: "+91 98765 43210", address: "12 Lake Road", city: "Hyderabad", state: "Telangana", postal: "500032" };
const order = (more: object = {}) => OrderRequestSchema.safeParse({ slotId: ID, items: [{ ticketTypeId: ID, count: 1 }], buyer, ...more }).success;

test("an order is checked before it is sent", () => {
  assert.ok(order());
  for (const bad of [
    { items: [] }, { items: [{ ticketTypeId: ID, count: 11 }] }, { items: [{ ticketTypeId: ID, count: 1 }, { ticketTypeId: ID, count: 1 }] },
    { items: [{ ticketTypeId: ID, count: 6 }, { ticketTypeId: OTHER, count: 5 }] },
    { buyer: { ...buyer, email: "asha@x" } }, { buyer: { ...buyer, phone: "12345" } }, { buyer: { ...buyer, phone: "0000000000" } }, { buyer: { ...buyer, postal: "012345" } }, { buyer: { ...buyer, name: " " } }, { price: 1 },
  ]) assert.ok(!order(bad), JSON.stringify(bad));
});

const type = (id: string, more: Partial<TicketType> = {}, rules: object = {}): TicketType => ({ id, name: id, description: "", price: 100, admits: 1, quantity: null, rules: TicketRulesSchema.parse({ key: id, ...rules }), ...more });
const slot = (left: number, sold: Record<string, number> = {}): Slot => ({ id: "s", startsAt: "", left, sold, extras: {} });

test("the page offers only what is left: of the date, the ticket and its section", () => {
  const a = type("a"), few = type("few", { quantity: 3 }), table = type("table", { admits: 4 });
  const lawn = type("lawn", {}, { section: "Lawn", places: 5 }), rug = type("rug", { admits: 2 }, { section: "Lawn", places: 5 });
  assert.equal(ticketsLeft(a, [a], slot(7)), 7);
  assert.equal(ticketsLeft(few, [few], slot(50, { few: 2 })), 1);
  assert.equal(ticketsLeft(table, [a, table], slot(9), { a: 2 }), 1); // two already in the cart
  assert.equal(ticketsLeft(rug, [lawn, rug], slot(50, { lawn: 2 })), 1);
  assert.equal(ticketsLeft(a, [a], slot(0)), 0);
});

test("the most of one ticket in the cart keeps to its rules and to ten in all", () => {
  const a = type("a"), b = type("b"), pairs = type("pairs", {}, { min: 2, max: 4 });
  assert.equal(maxCount(a, [a, b], slot(50), { b: 8 }), 2);
  assert.equal(maxCount(pairs, [pairs], slot(50), {}), 4);
  assert.equal(maxCount(pairs, [pairs], slot(1), {}), 0); // can't reach the least
});

test("what an organizer types becomes paise and India time", () => {
  const typed = { name: "GA", description: "", price: "800.50", admits: "1", quantity: "" };
  assert.deepEqual([BuiltTicketSchema.parse(typed).price, BuiltTicketSchema.parse(typed).quantity], [80_050, null]);
  assert.equal(BuiltTicketSchema.parse({ ...typed, price: "0" }).price, 0);
  assert.ok(!BuiltTicketSchema.safeParse({ ...typed, price: "0.50" }).success);
  assert.equal(SlotInputSchema.parse({ startsAt: "2099-01-01T18:00", capacity: "50" }).startsAt.toISOString(), "2099-01-01T12:30:00.000Z");
  assert.ok(!SlotInputSchema.safeParse({ startsAt: "2020-01-01T18:00", capacity: "50" }).success);
});

test("a phone booking needs a way to reach the guest, and how it was paid once collected", () => {
  const phone = { do: "paid", id: "", contactName: "Ravi", contactPhone: "98765 43210", contactEmail: "Ravi@X.in", slotId: ID, items: [{ ticketTypeId: ID, quantity: 1, unitPriceMinor: 100 }], payMinutes: 60, collect: false, paidBy: null };
  assert.equal((ListChangeSchema.parse(phone) as { contactEmail: string }).contactEmail, "ravi@x.in");
  for (const bad of [{ contactPhone: "123" }, { contactEmail: "x" }, { items: [] }, { payMinutes: 5 }, { slotId: "" }]) assert.ok(!ListChangeSchema.safeParse({ ...phone, ...bad }).success, JSON.stringify(bad));
  assert.ok(!ListChangeSchema.safeParse({ do: "collect", id: ID }).success);
});

test("a sold-out ticket can be waited for, and a kept place can't be bought", () => {
  const rules = { key: "a", from: "", to: "", donation: false, hidden: false, min: 1, max: 10, fee: false, gst: false, showEnd: false, section: "", places: null, note: "" };
  const [a, b] = ["a", "b"].map((key) => ({ id: key, name: key, description: "", price: 100, admits: 1, quantity: 2, rules: { ...rules, key } }));
  const wait = { open: true, on: null as string[] | null, auto: true, minutes: 180, most: null, each: 1, phone: false, joined: "", offered: "" };
  const slot = (part = {}) => ({ id: "s", startsAt: "", left: 5, sold: {}, extras: {}, ...part });
  const can = (type: typeof a, s: ReturnType<typeof slot>, w = wait) => canWait(type, [a, b], s, w);
  assert.deepEqual([can(a, slot()), can(a, slot({ left: 0 })), can(a, slot({ left: 0 }), { ...wait, open: false })], [false, true, false]);
  const own = { ...wait, on: ["a"] };
  assert.deepEqual([can(a, slot(), own), can(a, slot({ sold: { a: 2 } }), own), can(b, slot({ sold: { b: 2 } }), own)], [false, true, false]);
  assert.deepEqual([ticketsLeft(a, [a, b], slot({ kept: ["a"] })), can(a, slot({ kept: ["a"] }), own)], [0, true]);
});
test("the browser's own check of a phone number agrees with ours", () => {
  const ok = new RegExp(`^(?:${PHONE_PATTERN})$`, "v");
  assert.deepEqual(["98765 43210", "+91 98765-43210", " 9876543210 ", "0000000000", "000 000 0000", "+11 11111111", "12345"].map((n) => ok.test(n)), [true, true, true, false, false, false, false]);
});
