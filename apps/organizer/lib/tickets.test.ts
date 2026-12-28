import assert from "node:assert/strict";
import { test } from "node:test";
import * as T from "./tickets.ts";

const START = "2027-01-31T18:00";
const ticket = (over: Partial<T.Ticket> = {}): T.Ticket => ({ ...T.newTicket("paid"), price: "1000", ...over });
const setup = (over: Partial<T.Setup> = {}): T.Setup => ({ ...T.EMPTY_SETUP, ...over });
const promo = (kind: T.PromoKind, over: Partial<T.Promo> = {}): T.Promo => ({ ...T.newPromo(kind), name: "Early", off: "20", ...over });

test("a ticket is checked before it is saved", () => {
  const ok = ticket();
  assert.equal(T.checkTicket(ok, setup(), START)[0], "");
  assert.equal(T.checkTicket(ticket({ kind: "free", price: "" }), setup(), START)[0], "");
  for (const bad of [{ name: " " }, { quantity: "0" }, { quantity: "1.5" }, { price: "0" }, { price: "abc" }, { min: "5", max: "2" }, { max: "11" }, { quantity: "2", min: "3" }, { from: "2027-02-01T10:00" }, { from: "2027-01-05T10:00", to: "2027-01-05T10:00" }, { eticket: false }])
    assert.notEqual(T.checkTicket(ticket(bad), setup(), START)[0], "", JSON.stringify(bad));
  assert.match(T.checkTicket(ticket({ name: "general admission" }), setup({ tickets: [ok] }), START)[0], /already/);
});

test("places count people, and a section's tickets share its places", () => {
  const s = setup({ sections: [{ id: "f", name: "Floor", capacity: "120" }], tickets: [ticket({ quantity: "100", section: "f" }), ticket({ quantity: "50", admits: "2", section: "f" }), ticket({ quantity: "10", admits: "2" })] });
  assert.equal(T.places(s), 140);
  assert.equal(T.capacity({ ...s, capacity: "90" }), 90);
});

test("holds never pass the quantity", () => {
  const t = ticket({ quantity: "10" });
  const s = setup({ tickets: [t], holds: [{ id: "a", name: "Press", ticket: t.id, count: "6" }] });
  assert.equal(T.checkHold({ id: "b", name: "Family", ticket: t.id, count: "4" }, s)[0], "");
  assert.match(T.checkHold({ id: "b", name: "Family", ticket: t.id, count: "5" }, s)[0], /1 to 4/);
  assert.equal(T.checkHold({ id: "a", name: "Press", ticket: t.id, count: "10" }, s)[0], ""); // editing its own count
  assert.match(T.checkTicket({ ...t, quantity: "5", max: "5" }, s, START)[0], /on hold/);
});

test("discount sums", () => {
  assert.equal(T.totalWith(promo("standard"), 1000, 2), 1600);
  assert.equal(T.totalWith(promo("standard", { unit: "amount", off: "1500" }), 1000, 1), 0);
  assert.equal(T.totalWith(promo("quantity"), 1000, 2), 2000);
  assert.equal(T.totalWith(promo("quantity"), 1000, 4), 3600);
  assert.equal(T.totalWith(promo("bxgy"), 1000, 3), 3000);
  assert.equal(T.totalWith(promo("bxgy"), 1000, 4), 3000);
  assert.equal(T.totalWith(promo("bxgy"), 1000, 9), 7000);
});

test("discounts are checked", () => {
  const s = setup({ promos: [promo("code", { name: "HELLO" })] });
  assert.match(T.checkPromo(promo("code", { name: "hello" }), s, START)[0], /in use/);
  assert.equal(T.checkPromo(promo("code", { name: "VIP", off: "", reveal: true }), s, START)[0], "");
  for (const bad of [{ off: "" }, { off: "101" }, { all: false }, { limit: "0" }, { from: "2027-02-01T10:00" }]) assert.notEqual(T.checkPromo(promo("standard", bad), s, START)[0], "", JSON.stringify(bad));
  assert.notEqual(T.checkPromo(promo("bxgy", { get: "3", pay: "3" }), s, START)[0], "");
});

test("only a live discount for this ticket changes the shown price", () => {
  const a = ticket(), b = ticket();
  const s = setup({ tickets: [a, b], promos: [promo("standard", { all: false, to: [a.id] }), promo("code", { off: "90" })] });
  assert.equal(T.shownPrice(a, s, START, "2027-01-01T00:00"), 800);
  assert.equal(T.shownPrice(b, s, START, "2027-01-01T00:00"), 1000);
  assert.equal(T.shownPrice(a, s, START, "2027-02-01T00:00"), 1000);
});

test("removing a ticket drops its holds and never widens a discount", () => {
  const t = ticket();
  const s = T.removeTicket(setup({ tickets: [t], holds: [{ id: "h", name: "Press", ticket: t.id, count: "1" }], promos: [promo("standard", { all: false, to: [t.id] })] }), t.id);
  assert.deepEqual([s.tickets.length, s.holds.length, s.promos[0].all, s.promos[0].to.length], [0, 0, false, 0]);
});

test("times", () => {
  assert.equal(T.hoursBefore(START, 48), "2027-01-29T18:00");
});

test("a promotion fits on the end of its ticket", () => {
  assert.deepEqual(T.promoStub({ ...T.newPromo("quantity"), off: "20", minTickets: "3" }), ["20%", "off from the 3rd ticket"]);
  assert.deepEqual(T.promoStub(T.newPromo("bxgy")), ["4 for 3", ""]);
  assert.deepEqual(T.promoStub(T.newPromo("code")), ["Unlocks", "hidden tickets"]);
  assert.deepEqual(T.promoStub({ ...T.newPromo("standard"), unit: "amount", off: "1500" }), ["₹1,500", "off"]);
});

test("saving the side panel adds a new item, or changes the old one where it was", () => {
  const a = ticket(), b = ticket(), s = setup({ tickets: [a, b] });
  assert.deepEqual(T.withItem(s, { is: "ticket", x: { ...a, name: "Early" } }).tickets.map((t) => t.name), ["Early", b.name]);
  assert.equal(T.withItem(s, { is: "ticket", x: ticket() }).tickets.length, 3);
  assert.equal(T.checkItem({ is: "ticket", x: { ...a, name: "Early" } }, s, START)[0], "");
  assert.notEqual(T.checkItem({ is: "ticket", x: { ...a, name: " " } }, s, START)[0], "");
});

test("what is wrong comes with the boxes to fix", () => {
  const boxes = (over: Partial<T.Ticket>) => T.checkTicket(ticket(over), setup(), START).slice(1);
  assert.deepEqual(boxes({}), []);
  assert.deepEqual(boxes({ name: "" }), ["name"]);
  assert.deepEqual(boxes({ min: "5", max: "2" }), ["min", "max"]);
  assert.deepEqual(boxes({ max: "11" }), ["max"]);
  assert.deepEqual(boxes({ eticket: false }), ["eticket", "pickup"]);
  assert.deepEqual(boxes({ from: "2027-02-01T10:00" }), ["from"]);
  assert.deepEqual(boxes({ from: "2027-01-05T10:00", to: "2027-01-05T10:00" }), ["to"]);
  assert.deepEqual(T.checkPromo(promo("bxgy", { get: "3", pay: "3" }), setup(), START).slice(1), ["get", "pay"]);
});
test("a number that is too big, or has too many digits after the point, is told so", () => {
  const say = (over: Partial<T.Ticket>) => T.checkTicket(ticket(over), setup(), START)[0];
  assert.match(say({ quantity: "99999999" }), /at most 1,00,000/);
  assert.match(say({ quantity: "0" }), /whole number/);
  assert.match(say({ price: "99999999999" }), /most is ₹99,99,999/);
  assert.match(say({ price: "499.999" }), /2 digits after the point/);
  assert.match(say({ price: "0" }), /at least ₹1/);
  assert.match(T.checkAddon({ ...T.newAddon(), name: "Parking", quantity: "5", price: "12345678" }, START)[0], /most is/);
});

test("sales that end in the past are pointed out", () => {
  assert.match(T.overNote("2026-12-01T10:00", "2026-12-28T10:00"), /passed/);
  assert.deepEqual([T.overNote("", "2026-12-28T10:00"), T.overNote("2027-01-01T10:00", "2026-12-28T10:00")], ["", ""]);
});
