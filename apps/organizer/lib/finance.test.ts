import assert from "node:assert/strict";
import { test } from "node:test";
import type { Draft } from "../components/EventBuilder.tsx";
import { EMPTY } from "./draft.ts";
import * as F from "./finance.ts";
import { EMPTY_PAST } from "./orders.ts";
import { ALL_TIME } from "./reports.ts";
import { newTicket } from "./tickets.ts";

const NOW = "2026-12-22T12:00";
const ticket = { ...newTicket("paid"), id: "a", name: "General", price: "1000", quantity: "50", coverFee: true };
const show = (part: Partial<typeof ticket> = {}): Draft => ({ ...EMPTY, title: "Show", startDate: "2027-01-31", setup: { ...EMPTY.setup, tickets: [{ ...ticket, ...part }] }, pub: { ...EMPTY.pub, liveAt: "2026-12-01T10:00", sample: false } });

test("money arrives two working days after the payment", () => {
  assert.deepEqual(["2027-02-02T09:00", "2026-12-18T22:00", "2026-12-19T10:00"].map(F.payDay), ["2027-02-04", "2026-12-22", "2026-12-22"]);
});
test("the fee is 2% and the GST on it", () => {
  assert.equal(F.feeOn(800), 18.88);
  assert.equal(F.eventMoney(show(), NOW).taken, 0);
});
test("payouts stay empty without real bookings", () => {
  const r = F.finance(show(), EMPTY_PAST, NOW);
  assert.deepEqual(r.payouts, []);
  assert.equal(r.taken, 0);
  assert.deepEqual(F.findPayouts(r.payouts, { event: "", status: "", range: ALL_TIME, sort: "new" }, NOW), []);
});
test("amounts in words", () => {
  assert.deepEqual([0, 6200, 1562.24, 175047.68, 12000019, 0.29].map(F.inWords), ["Rupees zero only", "Rupees six thousand two hundred only", "Rupees one thousand five hundred sixty-two and twenty-four paise only", "Rupees one lakh seventy-five thousand forty-seven and sixty-eight paise only", "Rupees one crore twenty lakh nineteen only", "Rupees zero and twenty-nine paise only"]);
});
