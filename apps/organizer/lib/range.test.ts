import assert from "node:assert/strict";
import { test } from "node:test";
import { barsOf, presets, rangeOf } from "./range.ts";

const day = (d: string, taken: number) => ({ day: d, bookings: 1, people: 2, arrived: 0, taken, online: taken, refunded: 0, due: 0, fee: 0, gst: 0, discount: 0 });

test("the days asked for", () => {
  const today = "2026-12-26";
  assert.deepEqual(rangeOf("2026-12-01", "2026-12-10", today), { from: "2026-12-01", to: "2026-12-10" });
  assert.deepEqual(rangeOf("2026-12-10", "2026-12-01", today), { from: "2026-12-01", to: "2026-12-10" });
  for (const bad of ["", "x", "2026-02-31", "2026-13-01"]) assert.deepEqual(rangeOf(bad, "2026-12-10", today), { from: "2026-11-27", to: today }, bad);
  assert.equal(rangeOf("0001-01-01", "2026-12-10", today).from, "2020-01-01"); // a typed year must not make a million bars
});
test("quick choices, with the financial year from April", () => {
  const at = (today: string, name: string) => Object.values(presets(today).find(([x]) => x === name)![1]).join(" ");
  assert.equal(at("2026-12-26", "This financial year"), "2026-04-01 2026-12-26");
  assert.equal(at("2027-03-31", "This financial year"), "2026-04-01 2027-03-31");
  assert.equal(at("2027-04-01", "Last financial year"), "2026-04-01 2027-03-31");
  assert.equal(at("2027-01-05", "Last month"), "2026-12-01 2026-12-31");
});
test("bars are days, weeks or months, and keep every rupee", () => {
  const sales = [day("2026-12-01", 100), day("2026-12-26", 50)];
  const bars = (from: string, to: string) => barsOf(sales, { from, to });
  assert.deepEqual([bars("2026-12-01", "2026-12-26").length, bars("2026-10-01", "2026-12-26").length, bars("2026-01-15", "2026-12-26").length], [26, 13, 12]);
  for (const from of ["2026-12-01", "2026-10-01", "2026-01-15"]) {
    const all = bars(from, "2026-12-26");
    assert.equal(all.reduce((n, x) => n + x.taken, 0), 150);
    assert.deepEqual([all[0].from, all.at(-1)!.to], [from, "2026-12-26"]);
  }
  assert.deepEqual(bars("2026-01-15", "2026-12-26")[1], { from: "2026-02-01", to: "2026-02-28", taken: 0, people: 0, bookings: 0, refunded: 0 });
});
