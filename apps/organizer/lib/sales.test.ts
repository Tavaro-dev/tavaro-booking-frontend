import assert from "node:assert/strict";
import { test } from "node:test";
import type { Draft } from "../components/EventBuilder.tsx";
import { toCsv } from "./csv.ts";
import * as S from "./sales.ts";
import * as T from "./tickets.ts";

const NOW = "2026-12-22T12:00";
const a: T.Ticket = { ...T.newTicket("paid"), id: "a", price: "1000", quantity: "40" };
const b: T.Ticket = { ...T.newTicket("paid"), id: "b", price: "1800", quantity: "50", admits: "2", section: "s", min: "2" };
const setup: T.Setup = { ...T.EMPTY_SETUP, tickets: [a, b, { ...a, id: "c", hidden: true }], sections: [{ id: "s", name: "Balcony", capacity: "30" }], holds: [{ id: "h", name: "Press", ticket: "a", count: "30" }] };
const d = { startDate: "2027-01-31", startTime: "18:00", setup } as Draft;

test("sample bookings never oversell", () => {
  const all = S.sums(S.sampleOrders(d, NOW));
  assert.ok(all.sold.a > 0 && all.sold.a <= 10, `a ${all.sold.a}`);
  assert.ok(all.sold.b > 0 && all.sold.b * 2 <= 30, `b ${all.sold.b}`);
  assert.equal(all.sold.c, undefined);
  assert.ok(all.people <= T.capacity(setup));
});
test("sample bookings are steady, in the past, and within the limits", () => {
  const orders = S.sampleOrders(d, NOW);
  assert.deepEqual(orders, S.sampleOrders(d, NOW));
  assert.ok(orders.every((o) => o.at <= NOW));
  assert.ok(orders.filter((o) => o.lines[0].ticket === "b").every((o) => o.lines[0].count >= 2));
  assert.equal(new Set(orders.map((o) => o.code)).size, orders.length);
  assert.deepEqual(S.sampleOrders({ ...d, setup: T.EMPTY_SETUP }, NOW), []);
});
test("a refund moves money and tickets out of sales", () => {
  const before = S.sums(S.sampleOrders(d, NOW));
  const one = S.sampleOrders(d, NOW)[0];
  const after = S.sums(S.sampleOrders(d, NOW, [one.code]));
  assert.equal(after.sales, before.sales - S.orderTotal(one));
  assert.equal(after.refunds, S.orderTotal(one));
  assert.equal(after.tickets, before.tickets - S.orderTickets(one));
});
test("the chart adds up to the same sales", () => {
  const orders = S.sampleOrders(d, NOW);
  const week = S.trend(orders, NOW, 91);
  assert.equal(week.length, 13);
  assert.equal(week.at(-1)!.to, "2026-12-22");
  assert.equal(week.reduce((n, x) => n + x.sales, 0), S.sums(orders).sales);
  const days = S.trend(orders, NOW, 7);
  assert.deepEqual([days.length, days[0].from, days[0].to], [7, "2026-12-16", "2026-12-16"]);
});
test("axis steps", () => {
  assert.deepEqual(S.ticks(0), [0, 1]);
  assert.deepEqual(S.ticks(7), [0, 2, 4, 6, 8]);
  assert.deepEqual(S.ticks(9000), [0, 2500, 5000, 7500, 10000]);
});
test("addresses and spreadsheets", () => {
  assert.equal(S.slug("  Live in Concert: Café & Co! "), "live-in-concert-cafe-co");
  assert.equal(toCsv([["=1+1", 'a"b', -5]]), `"'=1+1","a""b","-5"`);
});
