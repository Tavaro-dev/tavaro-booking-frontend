import assert from "node:assert/strict";
import { test } from "node:test";
import type { Draft } from "../components/EventBuilder.tsx";
import { EMPTY } from "./draft.ts";
import * as F from "./finance.ts";
import { refund } from "./guests.ts";
import { allBookings, EMPTY_PAST } from "./orders.ts";
import { ALL_TIME } from "./reports.ts";
import { newTicket } from "./tickets.ts";

const NOW = "2026-12-22T12:00";
const ticket = { ...newTicket("paid"), id: "a", name: "General", price: "1000", quantity: "50", coverFee: true };
const show = (part: Partial<typeof ticket> = {}): Draft => ({ ...EMPTY, title: "Show", startDate: "2027-01-31", setup: { ...EMPTY.setup, tickets: [{ ...ticket, ...part }] }, pub: { ...EMPTY.pub, liveAt: "2026-12-01T10:00", sample: true } });
const d = show();
const run = (x: Draft | null = d, past = EMPTY_PAST, now = NOW) => F.finance(x, past, now);
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.01, `${a} is not ${b}`);

test("money arrives two working days after the payment", () => {
  assert.deepEqual(["2027-02-02T09:00", "2026-12-18T22:00", "2026-12-19T10:00"].map(F.payDay), ["2027-02-04", "2026-12-22", "2026-12-22"]); // Tuesday, Friday, Saturday
  for (const p of run().payouts) assert.equal(p.status, p.date <= "2026-12-22" ? "paid" : "way");
});
test("the fee is 2% and the GST on it, and guests can pay it instead", () => {
  assert.equal(F.feeOn(800), 18.88);
  const ours = F.eventMoney(d, NOW);
  close(ours.fees, ours.taken * 0.0236);
  close(ours.kept, ours.taken - ours.refunded - ours.fees);
  assert.equal(F.eventMoney(show({ coverFee: false }), NOW).fees, 0);
});
test("the lines add up to the amount, with GST, fees and refunds", () => {
  const x: Draft = { ...d, options: { ...d.options, tax: { ...d.options.tax, on: true, mode: "add" } } };
  const code = allBookings(x, EMPTY_PAST, NOW).find((r) => r.mine && r.status === "paid")!.code;
  for (const r of [run(), run(x), run(null), run({ ...x, pub: refund(x.pub, [code], NOW) })]) {
    for (const p of r.payouts) close(F.breakdown(p).reduce((n, [, v]) => n + v, 0), p.amount);
    const taken = r.payouts.reduce((n, p) => n + p.tickets + p.addons + p.gst, 0);
    close(r.paid + r.coming, taken - r.fees - r.refunded + r.refunds.reduce((n, c) => n + c.left, 0));
  }
});
test("a refund comes off later payouts only, and its fee is not given back", () => {
  const old = allBookings(null, EMPTY_PAST, NOW).find((e) => e.event === "Spring Gala" && e.status === "paid")!;
  const before = run();
  const r = run(d, refund(EMPTY_PAST, [old.code], NOW));
  const mine = r.refunds.find((c) => c.code === old.code)!;
  assert.ok(mine.from.length > 0 && mine.from.every((x) => x.date > "2026-12-22"));
  assert.equal(r.paid, before.paid); // already in the bank
  close(r.coming, before.coming - old.total + mine.left);
  assert.equal(r.fees, before.fees);
  const late = run(null, refund(EMPTY_PAST, [old.code], "2027-05-01T10:00"), "2027-05-02T10:00");
  assert.equal(late.refunds[0].left, old.total); // no payout left to take it from
});
test("cash and hand-added guests are never paid out", () => {
  const added = { code: "TV-7001", at: NOW, name: "A", email: "", phone: "", pay: "cash" as const, lines: [{ ticket: "a", name: "General", count: 1, admits: 1, price: 1000 }] };
  assert.deepEqual(F.eventMoney({ ...d, guests: { ...d.guests, added: [added] } }, NOW), F.eventMoney(d, NOW));
  assert.equal(F.eventMoney({ ...d, pub: { ...d.pub, sample: false } }, NOW).taken, 0);
});
test("every rupee guests paid is in one place", () => {
  const code = allBookings(d, EMPTY_PAST, NOW).find((r) => r.mine && r.status === "paid")!.code;
  for (const r of [run(), run(null), run({ ...d, pub: refund(d.pub, [code], NOW) }), run(null, refund(EMPTY_PAST, [allBookings(null, EMPTY_PAST, NOW)[0].code], "2027-05-01T10:00"), "2027-05-02T10:00")]) close(r.taken, r.paid + r.coming + r.fees + r.refunded - r.waiting);
});
test("amounts in words", () => {
  assert.deepEqual([0, 6200, 1562.24, 175047.68, 12000019, 0.29].map(F.inWords), ["Rupees zero only", "Rupees six thousand two hundred only", "Rupees one thousand five hundred sixty-two and twenty-four paise only", "Rupees one lakh seventy-five thousand forty-seven and sixty-eight paise only", "Rupees one crore twenty lakh nineteen only", "Rupees zero and twenty-nine paise only"]);
});
test("finding payouts", () => {
  const { payouts } = run();
  const find = (f: Partial<F.Find>) => F.findPayouts(payouts, { event: "", status: "", range: ALL_TIME, sort: "new", ...f }, NOW);
  const dates = find({}).map((p) => p.date);
  assert.deepEqual(dates, [...dates].sort().reverse());
  assert.deepEqual(find({ sort: "old" }).map((p) => p.date), [...dates].sort());
  assert.ok(find({ event: "Spring Gala" }).length > 0 && find({ event: "Spring Gala" }).every((p) => F.eventsOf(p).includes("Spring Gala")));
  assert.ok(find({ status: "way" }).every((p) => p.date > "2026-12-22"));
  assert.deepEqual(find({ range: { days: "custom", from: dates[0], to: dates[0] } }).map((p) => p.date), [dates[0]]);
});
