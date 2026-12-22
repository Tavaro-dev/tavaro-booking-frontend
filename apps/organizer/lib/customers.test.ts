import assert from "node:assert/strict";
import { test } from "node:test";
import * as C from "./customers.ts";
import { allBookings, EMPTY_PAST } from "./orders.ts";

const NOW = "2026-12-22T12:00";
const all = C.guestBook(null, EMPTY_PAST, NOW);
const who = (name: string, list = all) => list.find((p) => p.c.name === name)!;

test("customers have every booking on the Bookings page", () => {
  assert.equal(all.reduce((n, p) => n + p.list.length, 0), allBookings(null, EMPTY_PAST, NOW).length);
  assert.equal(who("Karthik Rao").spent, 33800);
  assert.equal(who("Karthik Rao").usual, 10); // 12, 10, 10 and 6
});
test("a refund counts for nothing", () => {
  const p = who("Rohan Mehta");
  const after = who("Rohan Mehta", C.guestBook(null, { ...EMPTY_PAST, refunded: [p.list[0].code] }, NOW));
  assert.deepEqual([p.count, p.stage, p.spent], [2, "back", 3400]);
  assert.deepEqual([after.count, after.stage, after.spent, after.list.length], [1, "once", 1800, 2]);
});
test("groups", () => {
  assert.equal(who("Vikram Singh").stage, "quiet");
  assert.equal(who("Sneha Iyer").stage, "once");
  const find = (group: "" | "vip" | C.Stage, q = "") => C.findPeople(all, { q, group, sort: "spent" });
  assert.equal(find("back").length + find("once").length + find("quiet").length, all.length);
  assert.ok(find("vip").every((p) => p.vip));
  assert.deepEqual(find("", "mumbai").map((p) => p.c.name), ["Vikram Singh"]);
  assert.equal(find("")[0].c.name, "Karthik Rao");
});
test("the year", () => {
  assert.deepEqual([C.yearOf(NOW)[0], C.yearOf(NOW)[11]], ["2026-01", "2026-12"]);
  assert.deepEqual([C.yearOf("2027-02-05T10:00")[0], C.yearOf("2027-02-05T10:00")[11]], ["2026-03", "2027-02"]);
  assert.equal(C.along("2025-12-31T10:00", C.yearOf(NOW)), null);
  assert.ok(C.along("2026-12-31T10:00", C.yearOf(NOW))! < 1);
  assert.deepEqual(["2026-12-22T01:00", "2026-12-21T23:00", "2026-12-05T10:00", "2026-04-12T10:00"].map((x) => C.ago(x, NOW)), ["Today", "Yesterday", "17 days ago", "8 months ago"]);
});
