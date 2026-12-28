import assert from "node:assert/strict";
import { test } from "node:test";
import { fileName } from "./csv.ts";

test("a download is named after its event, even one without a name", () => {
  assert.equal(fileName("Trial Night!", "guests"), "trial-night-guests.csv");
  assert.equal(fileName(" ", "guests"), "event-guests.csv");
});
