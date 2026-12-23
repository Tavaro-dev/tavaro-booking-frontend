import assert from "node:assert/strict";
import { test } from "node:test";
import * as C from "./customers.ts";
import { allBookings, EMPTY_PAST } from "./orders.ts";

const NOW = "2026-12-22T12:00";

test("customers stay empty until a customer list is connected", () => {
  assert.deepEqual(C.guestBook(null, EMPTY_PAST, NOW), []);
  assert.equal(allBookings(null, EMPTY_PAST, NOW).length, 0);
  assert.deepEqual(C.findPeople([], { q: "asha", group: "", sort: "spent" }), []);
});
test("the year", () => {
  assert.deepEqual([C.yearOf(NOW)[0], C.yearOf(NOW)[11]], ["2026-01", "2026-12"]);
  assert.deepEqual([C.yearOf("2027-02-05T10:00")[0], C.yearOf("2027-02-05T10:00")[11]], ["2026-03", "2027-02"]);
  assert.equal(C.along("2025-12-31T10:00", C.yearOf(NOW)), null);
  assert.ok(C.along("2026-12-31T10:00", C.yearOf(NOW))! < 1);
  assert.deepEqual(["2026-12-22T01:00", "2026-12-21T23:00", "2026-12-05T10:00", "2026-04-12T10:00"].map((x) => C.ago(x, NOW)), ["Today", "Yesterday", "17 days ago", "8 months ago"]);
});
