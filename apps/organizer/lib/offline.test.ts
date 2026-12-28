import assert from "node:assert/strict";
import { test } from "node:test";
import { EMPTY } from "./draft.ts";
import * as F from "./offline.ts";
import { EMPTY_OFFLINE, type Offline, type Way } from "./tax.ts";
import { newTicket } from "./tickets.ts";

const NOW = "2026-12-22T12:00";
const ticket = (part = {}) => ({ ...newTicket("paid"), price: "1000", ...part });
const event = (ways: Way[], part: Partial<Offline> = {}, t = [ticket()]) => ({
  ...EMPTY, startDate: "2027-01-31", setup: { ...EMPTY.setup, tickets: t },
  options: { ...EMPTY.options, offline: { ...EMPTY_OFFLINE, ...part, ways: Object.fromEntries(Object.keys(EMPTY_OFFLINE.ways).map((w) => [w, { on: ways.includes(w as Way), note: "" }])) as Offline["ways"] } },
});

test("offline bookings are not generated", () => {
  assert.deepEqual(F.offlineBookings(event([]), NOW), []);
  assert.deepEqual(F.offlineBookings(event(["venue"]), NOW), []);
  assert.equal(F.owed([], "paid"), 0);
});
