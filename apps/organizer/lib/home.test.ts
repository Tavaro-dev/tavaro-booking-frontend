import assert from "node:assert/strict";
import { test } from "node:test";
import * as H from "./home.ts";

const NOW = "2026-12-22T12:00";


test("days to go", () => {
  const at = (s: string) => H.toGo(s, NOW).join(" ");
  assert.deepEqual(["2026-12-22T11:00", "2026-12-22T18:00", "2026-12-23T01:00", "2027-01-31T18:00"].map(at), ["Now your event is on", "Today is the day", "1 day to go", "40 days to go"]);
});
test("sales are split into this week and the one before", () => {
  assert.deepEqual(H.weeks([1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2]), { last: 14, before: 7 });
});
