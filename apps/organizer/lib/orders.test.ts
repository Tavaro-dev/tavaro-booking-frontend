import assert from "node:assert/strict";
import { test } from "node:test";
import type { Draft } from "../components/EventBuilder.tsx";
import { EMPTY } from "./draft.ts";
import * as G from "./guests.ts";
import * as O from "./orders.ts";
import { newTicket } from "./tickets.ts";

const NOW = "2026-12-22T12:00";
const d: Draft = { ...EMPTY, title: "Show", startDate: "2027-01-31", setup: { ...EMPTY.setup, tickets: [{ ...newTicket("paid"), id: "a", name: "General", price: "1000", quantity: "50" }] }, pub: { ...EMPTY.pub, liveAt: "2026-12-01T10:00", sample: true } };
const all = O.allBookings(d, O.EMPTY_PAST, NOW);
const find = (f: Partial<O.Find>, list = all) => O.findEntries(list, { q: "", event: "", days: "", status: "", sort: "new", ...f }, NOW);

test("every event's bookings are there once, and the built event matches its own page", () => {
  assert.equal(new Set(all.map((e) => e.code)).size, all.length);
  assert.deepEqual(find({ event: "mine" }).map((e) => e.code), G.bookings(d, NOW).map((r) => r.code));
  assert.ok(O.eventsIn(all).some(([, name]) => name === "Spring Gala"));
  assert.ok(O.allBookings(EMPTY, O.EMPTY_PAST, NOW).every((e) => !e.mine)); // not published
  assert.ok(O.allBookings(null, O.EMPTY_PAST, NOW).length > 0);
});
test("an event with the same name as an older one stays apart", () => {
  const list = O.allBookings({ ...d, title: "Spring Gala" }, O.EMPTY_PAST, NOW);
  assert.ok(find({ event: "mine" }, list).every((e) => e.mine) && find({ event: "Spring Gala" }, list).every((e) => !e.mine));
});
test("refunds and corrected names on older bookings", () => {
  const old = find({ event: "Spring Gala" })[0];
  const list = O.allBookings(d, { ...O.EMPTY_PAST, refunded: [old.code], edits: { [old.code]: { name: "New Name", email: "new@example.com" } } }, NOW);
  const now = list.find((e) => e.code === old.code)!;
  assert.equal(now.status, "refunded");
  assert.equal(find({ q: "new name" }, list)[0].code, old.code);
  assert.equal(O.sumOf(list).sales, O.sumOf(all).sales - old.total);
  assert.equal(O.sumOf(list).refunds, O.sumOf(all).refunds + old.total);
  assert.equal(O.customerOf(now.phone), O.customerOf(old.phone));
});
test("filters", () => {
  assert.ok(find({ status: "over" }).every((e) => !G.holds(e)) && find({ status: "over" }).length > 0);
  assert.ok(find({ days: "90" }).length < all.length);
});
test("the bars hold every booking in the list once", () => {
  for (const [days, bars] of [["7", 7], ["30", 30], ["90", 13]] as const) {
    const list = find({ days });
    const b = O.barsOf(list, days, NOW);
    assert.equal(b.length, bars);
    assert.equal(b.at(-1)!.to, "2026-12-22");
    assert.equal(b.reduce((n, x) => n + x.n, 0), list.length);
  }
  const ever = O.barsOf(all, "", NOW);
  assert.equal(ever.reduce((n, x) => n + x.n, 0), all.length);
  assert.equal(new Set(ever.map((x) => x.from)).size, ever.length);
  const busy = ever.find((x) => x.n > 0)!;
  assert.equal(find({ span: busy }).length, busy.n);
});
