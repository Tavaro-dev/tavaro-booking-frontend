import assert from "node:assert/strict";
import { test } from "node:test";
import * as X from "./tax.ts";
import { newTicket } from "./tickets.ts";

const GSTIN = "27AAPFU0939F1ZV"; // the published example number
const on: X.Tax = { ...X.EMPTY_TAX, on: true, gstin: GSTIN, name: "Test" };
const ticket = (part = {}) => ({ ...newTicket("paid"), ...part });

test("GSTIN: format and check character", () => {
  assert.ok(X.okGstin(GSTIN));
  assert.ok(X.okGstin("27 aapfu0939f1zv"));
  for (const bad of ["27AAPFU0939F1ZO", "27AAPFU0993F1ZV", "27AAPFU0939F1Z", "AAAAPFU0939F1ZV", ""]) assert.ok(!X.okGstin(bad), bad);
});
test("GST is added on top or taken from inside the price", () => {
  assert.deepEqual(X.withTax(on, ticket(), 1000), { base: 1000, gst: 180, total: 1180, why: "" });
  assert.deepEqual(X.withTax({ ...on, mode: "include" }, ticket(), 1180), { base: 1000, gst: 180, total: 1180, why: "" });
  const odd = X.withTax({ ...on, mode: "include" }, ticket(), 999);
  assert.equal(Math.round((odd.base + odd.gst) * 100), 99900);
});
test("the ₹500 limit is for each person, and only for shows", () => {
  const x = { ...on, exempt: true };
  assert.equal(X.withTax(x, ticket(), 500).why, "small");
  assert.equal(X.withTax(x, ticket(), 501).gst, 90.18);
  assert.equal(X.withTax(x, ticket({ admits: "2" }), 1000).gst, 0);
  assert.equal(X.withTax(x, ticket({ admits: "2" }), 1002).gst, 180.36);
  assert.equal(X.withTax(on, ticket(), 500).gst, 90);
});
test("no GST when it is off, the ticket is free, or GST is off on that ticket", () => {
  const t = ticket();
  assert.equal(X.withTax(X.EMPTY_TAX, t, 1000).why, "off");
  assert.equal(X.withTax(on, ticket({ gst: false }), 1000).why, "off");
  const older = ticket({ gst: undefined as unknown as boolean });
  assert.equal(X.withTax({ ...on, all: false, to: ["other"] }, older, 1000).why, "off");
  assert.equal(X.withTax({ ...on, all: false, to: [older.id] }, older, 1000).gst, 180);
  assert.equal(X.withTax(on, ticket({ kind: "free" }), 0).why, "free");
  assert.equal(X.withTax({ ...on, rate: "abc" }, t, 1000).why, "unset");
});
test("tax settings are only checked when GST is on", () => {
  assert.deepEqual(X.taxProblems(X.EMPTY_TAX), {});
  assert.deepEqual(X.taxProblems(on), {});
  assert.deepEqual(Object.keys(X.taxProblems({ ...X.EMPTY_TAX, on: true, rate: "0", all: false })), ["gstin", "name", "rate"]);
});
test("offline: a transfer needs instructions, and only advance payments need a time limit", () => {
  const way = (w: X.Way, note = "", days = "3") => X.offlineProblems({ ...X.EMPTY_OFFLINE, days, ways: { ...X.EMPTY_OFFLINE.ways, [w]: { on: true, note } } });
  assert.deepEqual(X.offlineProblems({ ...X.EMPTY_OFFLINE, days: "" }), {});
  assert.deepEqual(way("venue", "", ""), {});
  assert.deepEqual(Object.keys(way("transfer", "", "0")), ["note", "days"]);
  assert.deepEqual(way("cheque"), {});
});
