import assert from "node:assert/strict";
import { test } from "node:test";
import { EMPTY } from "./draft.ts";
import { GUESTS_READY } from "@tavaro/core/rules";
import * as E from "./events.ts";
import { newTicket } from "./tickets.ts";

const NOW = "2026-12-22T12:00";
const row = (title: string, part: Partial<E.Row> = {}): E.Row => ({ id: title, title, status: "published", start: "2027-02-13T18:00", past: false, liveAt: "", sold: 0, capacity: 10, revenue: 0, refundsDue: 0, href: "", bookings: "", sample: false, menu: [], ...part });
const all = [row("Off", { status: "cancelled" }), row("Late", { sold: 9 }), row("Old", { start: "", past: true }), row("Idea", { status: "draft", start: "", past: true }), row("Soon", { start: "2027-01-31T18:00", revenue: 5 }), row("Later", { start: "2027-02-20T18:00" })];
const seen = (...a: [E.Filter, string, E.Sort]) => E.arrange(all, ...a).map(([head, list]) => [head, ...list.map((e) => e.title)]);

test("coming events are grouped by month, then drafts, past and cancelled", () => {
  assert.deepEqual(seen("all", "", "date"), [["January 2027", "Soon"], ["February 2027", "Late", "Later"], ["Drafts", "Idea"], ["Past or no date", "Old"], ["Cancelled", "Off"]]);
});
test("filters, search and the other orders", () => {
  assert.deepEqual(seen("published", " LATE", "date"), [["February 2027", "Late", "Later"]]);
  assert.deepEqual(seen("draft", "", "date"), [["Drafts", "Idea"]]);
  assert.equal(seen("all", "", "booked")[0][1], "Late");
  assert.equal(seen("all", "", "revenue")[0][1], "Soon");
  assert.deepEqual(seen("all", "nothing", "booked"), []);
});
test("how far away it is", () => {
  assert.deepEqual(["2026-12-22T11:00", "2026-12-22T18:00", "2026-12-23T01:00", "2027-02-13T18:00"].map((s) => E.away(s, NOW)), ["on now", "today", "tomorrow", "in 53 days"]);
});
test("the menu lists only what works for each event", () => {
  const names = (x: E.Shortcut[]) => x.map(([label]) => label);
  const lists = GUESTS_READY ? ["Guest lists"] : [];
  assert.deepEqual(names(E.siteMenu("1", "published")), ["Bookings and attendees", "Answers", ...lists, "Dates", "Tickets", "Order form", "Event details"]);
  assert.deepEqual(names(E.siteMenu("1", "draft")), [...lists, "Dates", "Tickets", "Order form", "Event details"]);
  assert.deepEqual(names(E.siteMenu("1", "cancelled")), ["Bookings and attendees", "Answers", "Dates", "Tickets"]);
  const bare = { ...EMPTY, title: "Gala" };
  assert.deepEqual(names(E.ofDraft(bare, NOW)!.menu), ["Edit event page", "Preview event page"]);
  const sells = { ...bare, setup: { ...EMPTY.setup, tickets: [newTicket("free")] } };
  assert.deepEqual(names(E.ofDraft(sells, NOW)!.menu), ["Edit event page", "Edit tickets", "Publish", "Preview event page"]);
  assert.equal(names(E.ofDraft({ ...sells, startDate: "2027-01-31", startTime: "18:00", pub: { ...EMPTY.pub, liveAt: "2026-12-01T10:00" } }, NOW)!.menu)[0], "Dashboard");
});
test("the event built in this browser", () => {
  assert.equal(E.ofDraft(EMPTY, NOW), null);
  const d = { ...EMPTY, title: "Gala", startDate: "2027-01-31", startTime: "18:00" };
  assert.deepEqual([E.ofDraft(d, NOW)!.status, E.ofDraft(d, NOW)!.href], ["draft", "/events/build"]);
  const live = (liveAt: string, x = d) => E.ofDraft({ ...x, pub: { ...x.pub, liveAt } }, NOW)!;
  assert.deepEqual([live("2026-12-01T10:00").status, live("2026-12-01T10:00").liveAt], ["published", ""]);
  assert.equal(live("2026-12-30T10:00").liveAt, "2026-12-30T10:00");
  assert.equal(live("2026-12-01T10:00", { ...d, startDate: "2026-12-20" }).past, true);
});
test("tickets and dates in plain words", () => {
  assert.equal(E.ticketsText("Couple Ticket × 1, Table, for 5 × 12"), "1 Couple Ticket, 12 Table, for 5");
  assert.deepEqual(E.dateParts("2027-02-13T18:00"), { day: "13", month: "February 2027", weekday: "Saturday", time: "6:00 pm" });
});
