import assert from "node:assert/strict";
import { test } from "node:test";
import type { Draft } from "../components/EventBuilder.tsx";
import { toCsv } from "./csv.ts";
import * as S from "./sales.ts";
import * as T from "./tickets.ts";

const NOW = "2026-12-22T12:00";
const d = { startDate: "2027-01-31", startTime: "18:00", setup: T.EMPTY_SETUP } as Draft;
const order = (part: Partial<S.Order> = {}): S.Order => ({
  code: "TV-1", name: "Asha", email: "asha@example.com", phone: "999", at: "2026-12-20T10:00",
  lines: [{ ticket: "a", name: "General", count: 2, admits: 1, price: 1000 }], extras: [], refunded: false, on: "", ...part,
});

test("there are no generated sample bookings", () => {
  assert.deepEqual(S.sampleOrders(d, NOW), []);
  assert.deepEqual(S.sampleOrders({ ...d, setup: T.EMPTY_SETUP }, NOW), []);
});
test("a refund moves money and tickets out of sales", () => {
  const paid = order();
  const refunded = order({ code: "TV-2", refunded: true });
  const after = S.sums([paid, refunded]);
  assert.equal(after.sales, S.orderTotal(paid));
  assert.equal(after.refunds, S.orderTotal(refunded));
  assert.equal(after.tickets, S.orderTickets(paid));
});
test("the chart adds up to the same sales", () => {
  const orders = [order(), order({ code: "TV-2", at: "2026-12-18T11:00" })];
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
