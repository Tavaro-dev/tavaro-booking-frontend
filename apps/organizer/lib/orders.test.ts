import assert from "node:assert/strict";
import { test } from "node:test";
import type { Draft } from "../components/EventBuilder.tsx";
import { EMPTY } from "./draft.ts";
import * as G from "./guests.ts";
import * as O from "./orders.ts";
import { newTicket } from "./tickets.ts";

const NOW = "2026-12-22T12:00";
const added = { code: "TV-7001", at: NOW, name: "Asha", email: "asha@example.com", phone: "999", pay: "cash" as const, lines: [{ ticket: "a", name: "General", count: 1, admits: 1, price: 1000 }] };
const d: Draft = { ...EMPTY, title: "Show", startDate: "2027-01-31", setup: { ...EMPTY.setup, tickets: [{ ...newTicket("paid"), id: "a", name: "General", price: "1000", quantity: "50" }] }, pub: { ...EMPTY.pub, liveAt: "2026-12-01T10:00", sample: false }, guests: { ...EMPTY.guests, added: [added] } };
const all = O.allBookings(d, O.EMPTY_PAST, NOW);
const find = (f: Partial<O.Find>, list = all) => O.findEntries(list, { q: "", event: "", days: "", status: "", sort: "new", ...f }, NOW);

test("bookings come only from the event in this browser", () => {
  assert.equal(new Set(all.map((e) => e.code)).size, all.length);
  assert.deepEqual(find({ event: "mine" }).map((e) => e.code), G.bookings(d, NOW).map((r) => r.code));
  assert.equal(O.allBookings(EMPTY, O.EMPTY_PAST, NOW).length, 0);
  assert.equal(O.allBookings(null, O.EMPTY_PAST, NOW).length, 0);
});
test("filters", () => {
  assert.equal(find({ status: "over" }).length, 0);
  assert.equal(find({ days: "90" }).length, all.length);
  assert.equal(find({ q: "asha" })[0].code, "TV-7001");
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
});
