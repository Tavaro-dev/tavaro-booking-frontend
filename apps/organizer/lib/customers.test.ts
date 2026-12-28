import assert from "node:assert/strict";
import { test } from "node:test";
import * as C from "./customers.ts";

const NOW = "2026-12-22T12:00";

const book = (id: string, email: string, paid: string, part: Partial<C.Visit> = {}): C.Visit => ({
  id, code: id, status: "paid", name: "Asha Rao", email, phone: "98765", address: "", city: "Pune", state: "", postal: "", total: 10000, people: 2, arrived: 0, at: "2026-12-25T18:00", paid,
  tickets: "", paymentId: "", paidBy: "", extras: [], answers: [], offers: [], arrivals: [], discount: 0, fee: 0, gst: 0, event: "Joy", eventId: "joy", ...part,
});

test("one customer for each email, with their newest details", () => {
  const [p, ...rest] = C.guestBook([book("b1", "asha@x.in", "2026-11-01T10:00", { city: "Goa" }), book("b2", "Asha@X.in", "2026-12-20T10:00", { name: "Asha R", people: 4 })], NOW);
  assert.equal(rest.length, 0);
  assert.deepEqual([p.id, p.name, p.city, p.joined, p.last, p.count, p.spent, p.usual, p.stage], ["b1", "Asha R", "Pune", "2026-11-01T10:00", "2026-12-20T10:00", 2, 20000, 3, "back"]);
  assert.deepEqual(p.list.map((x) => x.id), ["b2", "b1"]);
});
test("without an email the phone decides, and without both each booking is its own", () => {
  const people = C.guestBook([book("b1", "", "2026-12-01T10:00"), book("b2", "", "2026-12-02T10:00"), book("b3", "", "2026-12-03T10:00", { phone: "" }), book("b4", "", "2026-12-04T10:00", { phone: "" })], NOW);
  assert.deepEqual(people.map((p) => p.list.length).sort(), [1, 1, 2]);
});
test("a cancelled free booking is kept but not counted", () => {
  const [p] = C.guestBook([book("b1", "a@x.in", "2026-12-01T10:00"), book("b2", "a@x.in", "2026-12-02T10:00", { status: "cancelled", total: 0 })], NOW);
  assert.deepEqual([p.list.length, p.count], [2, 1]);
});

test("refunded bookings are kept but not counted", () => {
  const [p] = C.guestBook([book("b1", "a@x.in", "2026-12-01T10:00"), book("b2", "a@x.in", "2026-12-02T10:00", { status: "refunded" })], NOW);
  assert.deepEqual([p.list.length, p.count, p.spent, p.last, p.stage], [2, 1, 10000, "2026-12-01T10:00", "once"]);
  const [none] = C.guestBook([book("b1", "a@x.in", "2026-12-01T10:00", { status: "refund_due" })], NOW);
  assert.deepEqual([none.count, none.spent, none.usual, none.last, none.stage], [0, 0, 0, "", "none"]);
});
test("half a year without a booking is quiet", () => {
  const stage = (paid: string) => C.guestBook([book("b1", "a@x.in", paid)], NOW)[0].stage;
  assert.deepEqual(["2026-06-01T10:00", "2026-07-01T10:00"].map(stage), ["quiet", "once"]);
});
test("filters the booking system would refuse are left out", () => {
  const all = { event: "gala", city: "Pune", min: "500", from: "2026-01-01", to: "2026-12-31", label: "VIP", habit: "missed" };
  assert.deepEqual(C.cleanFilters(all), all);
  assert.deepEqual(C.cleanFilters({ event: "", city: "x".repeat(101), min: "-1", from: "2026-02-31", to: "soon", label: "x".repeat(31), habit: "toString" }), {});
});
test("the year", () => {
  assert.deepEqual([C.yearOf(NOW)[0], C.yearOf(NOW)[11]], ["2026-01", "2026-12"]);
  assert.deepEqual([C.yearOf("2027-02-05T10:00")[0], C.yearOf("2027-02-05T10:00")[11]], ["2026-03", "2027-02"]);
  assert.equal(C.along("2025-12-31T10:00", C.yearOf(NOW)), null);
  assert.ok(C.along("2026-12-31T10:00", C.yearOf(NOW))! < 1);
  assert.deepEqual(["2026-12-22T01:00", "2026-12-21T23:00", "2026-12-05T10:00", "2026-04-12T10:00"].map((x) => C.ago(x, NOW)), ["Today", "Yesterday", "17 days ago", "8 months ago"]);
});
