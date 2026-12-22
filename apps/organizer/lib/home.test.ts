import assert from "node:assert/strict";
import { test } from "node:test";
import type { Draft } from "../components/EventBuilder.tsx";
import * as H from "./home.ts";
import { EMPTY_PUBLISHING } from "./publish.ts";
import { EMPTY_SETUP, newTicket } from "./tickets.ts";

const NOW = "2026-12-22T12:00";
const d = {
  title: "Gala", startDate: "2027-01-31", startTime: "18:00", endDate: "", endTime: "", cover: "",
  setup: { ...EMPTY_SETUP, tickets: [{ ...newTicket("paid"), price: "500", from: "2027-01-02T10:00" }] },
  pub: { ...EMPTY_PUBLISHING, liveAt: "2026-12-22T10:00", refunds: "yes", refundDays: "7" },
} as unknown as Draft;

test("days to go", () => {
  const at = (s: string) => H.toGo(s, NOW).join(" ");
  assert.deepEqual(["2026-12-22T11:00", "2026-12-22T18:00", "2026-12-23T01:00", "2027-01-31T18:00"].map(at), ["Now your event is on", "Today is the day", "1 day to go", "40 days to go"]);
});
test("sales are split into this week and the one before", () => {
  assert.deepEqual(H.weeks([1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2]), { last: 14, before: 7 });
});
test("the timeline is in order and skips what no longer applies", () => {
  const e = H.fromDraft(d, NOW, 5, 100)!;
  assert.deepEqual(H.timeline(e, NOW).map((x) => x.at.slice(0, 10)), ["2026-12-22", "2027-01-02", "2027-01-24", "2027-01-24", "2027-01-31", "2027-02-01"]);
  const soon = H.timeline({ ...e, start: "2026-12-25T18:00", end: "2026-12-25T22:00", onSale: "", refundBy: "2026-12-18T18:00" }, NOW);
  assert.deepEqual(soon.map((x) => x.title), ["Gala is now live", "Event day", "Thank your guests"]);
  assert.equal(H.timeline({ ...e, liveAt: "2026-12-30T10:00" }, NOW)[0].title, "Gala goes live");
});
test("only a published event that has not ended is shown", () => {
  assert.equal(H.fromDraft({ ...d, pub: { ...d.pub, liveAt: "" } }, NOW, 0, 0), null);
  assert.equal(H.fromDraft({ ...d, startDate: "2026-12-21" }, NOW, 0, 0), null);
  assert.ok(H.fromDraft({ ...d, startDate: "2026-12-22", startTime: "09:00" }, NOW, 0, 0));
});
