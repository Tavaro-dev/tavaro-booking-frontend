import assert from "node:assert/strict";
import { test } from "node:test";
import { EMPTY } from "./draft.ts";
import * as F from "./offline.ts";
import { sampleOrders, sums } from "./sales.ts";
import { EMPTY_OFFLINE, EMPTY_TAX, type Offline, type Way } from "./tax.ts";
import { capacity, newTicket } from "./tickets.ts";

const NOW = "2026-12-22T12:00";
const ticket = (part = {}) => ({ ...newTicket("paid"), price: "1000", ...part });
const event = (ways: Way[], part: Partial<Offline> = {}, t = [ticket()]) => ({
  ...EMPTY, startDate: "2027-01-31", setup: { ...EMPTY.setup, tickets: t },
  options: { ...EMPTY.options, offline: { ...EMPTY_OFFLINE, ...part, ways: Object.fromEntries(Object.keys(EMPTY_OFFLINE.ways).map((w) => [w, { on: ways.includes(w as Way), note: "" }])) as Offline["ways"] } },
});

test("when payment is due", () => {
  assert.equal(F.dueAt("cheque", "2026-12-22T12:00", "3", "2027-01-31T18:00"), "2026-12-25T12:00");
  assert.equal(F.dueAt("cheque", "2027-01-30T12:00", "3", "2027-01-31T18:00"), "2027-01-31T18:00");
  assert.equal(F.dueAt("venue", "2026-12-22T12:00", "3", "2027-01-31T18:00"), "2027-01-31T18:00");
});
test("status: time runs out for everyone but guests paying at the venue", () => {
  assert.equal(F.statusOf("cheque", NOW, NOW, false, false), "late");
  assert.equal(F.statusOf("cheque", "2026-12-22T12:01", NOW, false, false), "unpaid");
  assert.equal(F.statusOf("cheque", NOW, NOW, true, false), "paid");
  assert.equal(F.statusOf("venue", NOW, "2027-02-01T00:00", false, false), "unpaid");
});
test("no bookings until an offline way and a paid ticket are on", () => {
  assert.deepEqual(F.offlineBookings(event([]), NOW), []);
  assert.deepEqual(F.offlineBookings(event(["venue"], { all: false, to: [] }), NOW), []);
  assert.deepEqual(F.offlineBookings(event(["venue"], {}, [{ ...ticket(), kind: "free" }]), NOW), []);
});
test("the list is steady, fits the event, and paying moves one booking", () => {
  const d = event(["venue", "transfer", "cheque"]);
  const list = F.offlineBookings(d, NOW);
  assert.ok(list.length > 3);
  assert.deepEqual(F.offlineBookings(d, NOW), list);
  assert.ok(sums(sampleOrders(d, NOW)).people + list.reduce((n, x) => n + x.people, 0) <= capacity(d.setup));
  const x = list.find((y) => y.status === "unpaid" && y.way !== "venue")!;
  const after = F.offlineBookings({ ...d, options: { ...d.options, offline: { ...d.options.offline, paid: { [x.code]: NOW } } } }, NOW);
  assert.equal(F.owed(after, "paid"), x.total);
  assert.equal(F.owed(after, "unpaid"), F.owed(list, "unpaid") - x.total);
});
test("GST on top is part of what the guest owes", () => {
  const d = event(["cheque"]);
  const [x] = F.offlineBookings({ ...d, options: { ...d.options, tax: { ...EMPTY_TAX, on: true } } }, NOW);
  assert.equal(x.total, x.count * 1180);
});
