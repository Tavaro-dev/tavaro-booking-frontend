import assert from "node:assert/strict";
import { test } from "node:test";
import type { Draft } from "./draft.ts";
import { EMPTY } from "./draft.ts";
import * as F from "./finance.ts";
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
