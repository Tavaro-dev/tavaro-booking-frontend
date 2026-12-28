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
  assert.deepEqual(seen("now", "", "date").map(([head]) => head), ["January 2027", "February 2027", "Drafts"]);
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
  assert.deepEqual(names(E.siteMenu({ id: "1", status: "published" })), ["Bookings and attendees", "Answers", "Waitlist", ...lists, "Dates", "Tickets", "Order form", "Event details"]);
  assert.deepEqual(names(E.siteMenu({ id: "1", status: "draft" })), [...lists, "Dates", "Tickets", "Order form", "Event details"]);
  assert.deepEqual(names(E.siteMenu({ id: "1", status: "cancelled" })), ["Bookings and attendees", "Answers", "Dates", "Tickets"]);
  assert.deepEqual(names(E.siteMenu({ id: "1", status: "draft", everLive: true })).slice(0, 2), ["Bookings and attendees", "Answers"]); // taken off sale
  const bare = { ...EMPTY, title: "Gala" };
  assert.deepEqual(names(E.ofDraft(bare, NOW, "d1").menu), ["Edit event page", "Preview event page"]);
  const sells = { ...bare, setup: { ...EMPTY.setup, tickets: [newTicket("free")] } };
  assert.deepEqual(names(E.ofDraft(sells, NOW, "d1").menu), ["Edit event page", "Edit tickets", "Publish", "Preview event page"]);
  assert.equal(names(E.ofDraft({ ...sells, startDate: "2027-01-31", startTime: "18:00", pub: { ...EMPTY.pub, liveAt: "2026-12-01T10:00" } }, NOW, "d1").menu)[0], "Dashboard");
});
test("an unfinished event, and one that was only tried out", () => {
  assert.deepEqual([E.ofDraft(EMPTY, NOW, "d1").title, E.ofDraft(EMPTY, NOW, "d1").start], ["Untitled event", ""]);
  const d = { ...EMPTY, title: "Gala", startDate: "2027-01-31", startTime: "18:00" };
  assert.deepEqual([E.ofDraft(d, NOW, "d1").status, E.ofDraft(d, NOW, "d1").href], ["draft", "/events/build?draft=d1"]);
  const live = (liveAt: string, x = d) => E.ofDraft({ ...x, pub: { ...x.pub, liveAt } }, NOW, "d1");
  assert.deepEqual([live("2026-12-01T10:00").status, live("2026-12-01T10:00").liveAt], ["published", ""]);
  assert.equal(live("2026-12-30T10:00").liveAt, "2026-12-30T10:00");
  assert.equal(live("2026-12-01T10:00", { ...d, startDate: "2026-12-20" }).past, true);
});
test("tickets and dates in plain words", () => {
  assert.equal(E.ticketsText("Couple Ticket × 1, Table, for 5 × 12"), "1 Couple Ticket, 12 Table, for 5");
  assert.deepEqual(E.dateParts("2027-02-13T18:00"), { day: "13", month: "February 2027", weekday: "Saturday", time: "6:00 pm" });
});

test("an event taken off sale still has its bookings", () => {
  assert.deepEqual([{ status: "published" }, { status: "cancelled" }, { status: "draft", everLive: true }, { status: "draft", everLive: false }, { status: "draft" }].map((e) => E.hasBookings(e as Parameters<typeof E.hasBookings>[0])), [true, true, true, false, false]);
});
test("a search finds a phone number however either was typed", () => {
  for (const saved of ["+91 98765 43210", "9876543210", "098765-43210"]) for (const typed of ["9876543210", "98765 43210", "+919876543210", "09876543210", "43210"]) assert.ok(E.finds(typed, [], saved), `${typed} in ${saved}`);
  assert.ok(!E.finds("9876543211", ["Asha"], "+91 98765 43210"));
  assert.ok(!E.finds("(", ["Asha"], "98765"));
  assert.deepEqual([E.finds(" ASHA ", ["Asha Rao", undefined]), E.finds("", []), E.finds("tvr1", ["TVR1ABC"], "")], [true, true, true]);
});
