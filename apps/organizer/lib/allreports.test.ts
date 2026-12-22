import assert from "node:assert/strict";
import { test } from "node:test";
import type { Draft } from "../components/EventBuilder.tsx";
import * as A from "./allreports.ts";
import { EMPTY } from "./draft.ts";
import { newQuestion } from "./options.ts";
import { allBookings, EMPTY_PAST, sumOf } from "./orders.ts";
import { ALL_TIME, analyse, report, type Range } from "./reports.ts";
import { newTicket } from "./tickets.ts";

const NOW = "2026-12-22T12:00"; // a Tuesday
const d: Draft = { ...EMPTY, title: "Show", startDate: "2027-01-31", setup: { ...EMPTY.setup, tickets: [{ ...newTicket("paid"), id: "a", name: "General", price: "1000", quantity: "50" }] }, pub: { ...EMPTY.pub, liveAt: "2026-12-01T10:00", sample: true }, options: { ...EMPTY.options, form: { ...EMPTY.options.form, questions: [newQuestion("Song?")] } } };
const list = allBookings(d, EMPTY_PAST, NOW);
const run = (id: A.AllId, event = "", range: Range = ALL_TIME, x: Draft | null = d, all = list) => A.reportAll(id, x, all, NOW, range, event);

test("every sales report agrees with the bookings page", () => {
  for (const [event, rows] of [["", list], ["Spring Gala", list.filter((r) => r.event === "Spring Gala")]] as const) {
    const { sales, refunds } = sumOf([...rows]);
    assert.equal(run("orders", event).foot!.at(-1), sales);
    assert.equal(run("tickets", event).foot!.at(-1), sales);
    assert.equal(run("channels", event).foot![5], sales);
    assert.deepEqual(run("events", event).foot!.slice(-2), [refunds, sales]);
  }
});
test("one event reads the same as its own report", () => {
  for (const id of ["orders", "channels", "tickets", "places"] as const) assert.deepEqual(run(id, "mine").rows.map((r) => r.slice(1)), report(id, d, NOW, ALL_TIME).rows);
});
test("rows line up with their columns, in every report", () => {
  for (const id of Object.keys(A.ALL) as A.AllId[]) {
    const r = run(id);
    assert.ok(r.rows.every((row) => row.length === r.cols.length) && (!r.foot || r.foot.length === r.cols.length), id);
  }
  assert.ok(run("answers").rows.length > 0 && run("guests").rows.length > 0);
});
test("each report's answer adds up to the report", () => {
  const of = (id: A.AllId, event = "") => A.answerOf(id, run(id, event));
  const all = (x: A.Answer | null) => x!.shares.reduce((n, [, v]) => n + v, 0);
  const { sales } = sumOf(list);
  for (const id of ["events", "tickets", "channels"] as const) assert.ok(Math.abs(all(of(id)) - sales) < 0.01, id);
  assert.match(of("events")!.say, /^.+ sold the most, ₹/);
  assert.match(of("events", "Spring Gala")!.say, /^Spring Gala sold ₹/);
  assert.equal(all(of("places")), 50);
  assert.match(of("places")!.say, /^\d+ tickets? left to sell$/);
  assert.equal(all(of("guests")), run("guests").foot!.at(-1));
  assert.match(of("arrivals")!.say, /^\d+ of \d+ people arrived$/);
  for (const id of Object.keys(A.ALL) as A.AllId[]) assert.equal(A.answerOf(id, { cols: [], rows: [] }), null);
});
test("dates, and no published event", () => {
  assert.ok(Number(run("events", "", { days: "30", from: "", to: "" }).foot![1]) < Number(run("events").foot![1]));
  const older = allBookings(null, EMPTY_PAST, NOW);
  assert.equal(run("events", "", ALL_TIME, null, older).rows.length, 3);
  for (const id of ["places", "arrivals", "answers"] as const) assert.deepEqual(run(id, "", ALL_TIME, null, older).rows, []);
  assert.deepEqual(run("orders", "", ALL_TIME, null, []).rows, []);
});
test("analytics by event adds up", () => {
  const { groups, total } = analyse(list, NOW, ALL_TIME, "event", "");
  assert.equal(groups.length, 4);
  assert.equal(groups.reduce((n, g) => n + g.sales, 0), total.sales);
  assert.equal(total.sales, sumOf(list).sales);
});
test("when a scheduled report goes out", () => {
  const next = (every: A.Every, weekday = "1", now = NOW) => A.nextSend({ every, weekday }, now);
  assert.equal(next("day"), "2026-12-23T08:00");
  assert.equal(next("day", "1", "2026-12-22T07:59"), "2026-12-22T08:00");
  assert.equal(next("week"), "2026-12-28T08:00");
  assert.equal(next("week", "2"), "2026-12-29T08:00"); // today's has gone
  assert.equal(next("week", "7"), "2026-12-27T08:00");
  assert.equal(next("month"), "2027-01-01T08:00");
});
test("who gets it", () => {
  assert.deepEqual(A.readTo("A@x.com, b@x.com;\n a@x.com"), ["a@x.com", "b@x.com"]);
  assert.equal(A.checkTo("a@x.com"), "");
  assert.match(A.checkTo("a@x.com, bob"), /^bob isn't/);
  assert.match(A.checkTo(" "), /at least one/);
  assert.match(A.checkTo(Array.from({ length: 11 }, (_, i) => `a${i}@x.com`).join(",")), /Up to 10/);
});
