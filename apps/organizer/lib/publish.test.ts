import assert from "node:assert/strict";
import { test } from "node:test";
import type { Draft } from "./draft.ts";
import { EMPTY_OPTIONS } from "./options.ts";
import { EMPTY_GUESTS } from "./guests.ts";
import * as P from "./publish.ts";
import * as T from "./tickets.ts";

const NOW = "2026-12-22T12:00";
const ticket = (over: Partial<T.Ticket> = {}): T.Ticket => ({ ...T.newTicket("paid"), price: "1000", ...over });
const draft = (over: Partial<Draft> = {}, pub: Partial<P.Publishing> = {}): Draft => ({
  title: "Concert", summary: "One night.", cover: "x", type: "single", startDate: "2027-01-31", startTime: "18:00", endDate: "", endTime: "22:00", dates: [], where: "venue", place: "Tavaro", link: "",
  overview: "", age: "", door: "", parking: "", faqs: [], lineup: [], agenda: [], setup: { ...T.EMPTY_SETUP, tickets: [ticket()] },
  pub: { ...P.EMPTY_PUBLISHING, kind: "Concert", category: "Social", ...pub }, options: EMPTY_OPTIONS, guests: EMPTY_GUESTS, ...over,
});
const texts = (d: Draft) => P.blockers(d, NOW).map((b) => b.text).join(" ");

test("a complete event can be published", () => assert.deepEqual(P.blockers(draft(), NOW), []));

test("a scheduled event that has gone live is not asked for a new time", () => assert.deepEqual(P.blockers(draft({}, { when: "later", at: "2026-12-20T10:00", liveAt: "2026-12-20T10:00" }), NOW), []));

test("what is missing stops it", () => {
  const cases: [Draft, RegExp][] = [
    [draft({ cover: "" }), /photo/], [draft({ startDate: "2026-12-01" }), /passed/], [draft({ type: "days", endDate: "2027-01-30" }), /after the first/],
    [draft({ where: "online", link: "zoom" }), /link/], [draft({ setup: T.EMPTY_SETUP }), /one ticket/], [draft({ setup: { ...T.EMPTY_SETUP, tickets: [ticket({ hidden: true })] } }), /hidden/],
    [draft({}, { kind: "" }), /type/], [draft({}, { access: "password", password: "ab" }), /password/],
    [draft({}, { when: "later" }), /when/], [draft({}, { when: "later", at: "2026-12-01T10:00" }), /passed/], [draft({}, { when: "later", at: "2027-02-01T10:00" }), /before the event/],
    [draft({}, { refundDays: "0" }), /1 to 90/], [draft({}, { refundDays: "60" }), /fewer days/],
  ];
  for (const [d, want] of cases) assert.match(texts(d), want);
});

test("moving the date earlier catches tickets saved for the old one", () =>
  assert.match(texts(draft({ startDate: "2027-01-05", setup: { ...T.EMPTY_SETUP, tickets: [ticket({ from: "2027-01-10T10:00" })] } }, { refundDays: "1" })), /General Admission: Sales must start/));

test("refund rules do not apply to a free event", () =>
  assert.equal(texts(draft({ setup: { ...T.EMPTY_SETUP, tickets: [{ ...T.newTicket("free") }] } }, { refundDays: "" })), ""));

test("refund deadline, state and price", () => {
  assert.equal(P.refundBy(draft()), "2027-01-24T18:00");
  assert.deepEqual(["", "2027-01-01T10:00", NOW].map((liveAt) => P.stateOf({ ...P.EMPTY_PUBLISHING, liveAt }, NOW)), ["draft", "scheduled", "published"]);
  assert.equal(P.fromPrice(draft(), NOW), "₹1,000");
  assert.equal(P.fromPrice(draft({ setup: { ...T.EMPTY_SETUP, tickets: [ticket(), ticket({ price: "10", hidden: true }), ticket({ price: "800" })] } }), NOW), "From ₹800");
  const with_ = (...tickets: T.Ticket[]) => P.fromPrice(draft({ setup: { ...T.EMPTY_SETUP, tickets } }), NOW);
  assert.equal(with_(ticket(), ticket({ kind: "donation", price: "100" })), "From ₹100");
  assert.equal(with_(ticket(), ticket({ kind: "donation", price: "" })), "Pay what you want, or from ₹1,000");
  assert.equal(with_(ticket({ kind: "donation", price: "" })), "Pay what you want");
});

test("tags", () => {
  assert.deepEqual(P.addTags(["Music"], " #music, live  show ,,"), ["Music", "live show"]);
  assert.equal(P.addTags([], "a,b,c,d,e,f,g,h,i,j,k,l").length, P.MAX_TAGS);
});

test("a wrong reply address stops publishing", () => {
  const found = P.blockers(draft({ options: { ...EMPTY_OPTIONS, confirm: { ...EMPTY_OPTIONS.confirm, replyTo: "exp@tavaro" } } }), NOW);
  assert.deepEqual(found.map((x) => x.step), ["confirmation"]);
});
