import assert from "node:assert/strict";
import { test } from "node:test";
import { formatDays } from "../../ui/src/format.ts";

test("an event over several days shows its first and last", () => {
  const at = "2027-01-30T12:30:00.000Z";
  assert.equal(formatDays(at, "3 days"), "Sat, 30 Jan 2027 to Mon, 01 Feb 2027");
  for (const one of [undefined, null, "", "1 day", "2 hours"]) assert.equal(formatDays(at, one), "Sat, 30 Jan 2027");
});
