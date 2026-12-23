import assert from "node:assert/strict";
import { test } from "node:test";
import type { Draft } from "../components/EventBuilder.tsx";
import * as D from "./dates.ts";
import { EMPTY } from "./draft.ts";
import * as G from "./guests.ts";
import { blockers } from "./publish.ts";
import { newTicket } from "./tickets.ts";

const NOW = "2027-03-10T12:00";
const A = { ...newTicket("paid"), id: "a", name: "General", price: "1000", quantity: "10" };
const event = (part: Partial<Draft> = {}): Draft => ({ ...EMPTY, title: "Show", type: "recurring", dates: ["2027-03-06", "2027-03-13", "2027-03-20"], setup: { ...EMPTY.setup, tickets: [A] }, pub: { ...EMPTY.pub, liveAt: "2027-01-01T10:00", sample: false }, ...part });

test("filling in every Saturday and Sunday", () => {
  assert.deepEqual(D.everyWeek("2027-03-01", "2027-03-14", [5, 6]), ["2027-03-06", "2027-03-07", "2027-03-13", "2027-03-14"]);
  assert.deepEqual(D.everyWeek("2027-03-14", "2027-03-01", [5]), []);
  assert.equal(D.everyWeek("2027-01-01", "2030-01-01", [0, 1, 2, 3, 4, 5, 6]).length, D.MAX_DATES);
  assert.deepEqual(D.withDates(["2027-03-13"], ["2027-03-06", "2027-03-13"]), ["2027-03-06", "2027-03-13"]);
});
test("an event that repeats starts on its next date", () => {
  assert.equal(D.startOf(event(), NOW), "2027-03-13T18:00");
  assert.equal(D.startOf(event(), "2027-04-01T00:00"), "2027-03-20T18:00");
  assert.equal(D.endOf(event()), "2027-03-20T22:00");
  assert.equal(D.whenText(event(), NOW), "3 dates, next 13 Mar 2027, 6:00 pm");
});
test("ending after midnight", () => {
  const d = event({ type: "single", startDate: "2027-03-31", startTime: "20:00", endTime: "01:00" });
  assert.equal(D.endOf(d), "2027-04-01T01:00");
  assert.equal(D.dateProblem(d, NOW), "");
});
test("what is missing", () => {
  assert.match(D.dateProblem(event({ dates: [] }), NOW), /at least one/);
  assert.match(D.dateProblem(event({ dates: ["2027-03-01"] }), NOW), /Every date/);
  const days = { type: "days" as const, startDate: "2027-03-12" };
  assert.match(D.dateProblem(event(days), NOW), /last day/);
  assert.match(D.dateProblem(event({ ...days, endDate: "2027-03-12" }), NOW), /after the first/);
  assert.equal(D.dateProblem(event({ ...days, endDate: "2027-03-14" }), NOW), "");
  assert.ok(blockers(event({ dates: [] }), NOW).some((x) => x.at === "when"));
});
test("older saved events keep their dates", () => {
  assert.deepEqual(D.upgrade({ type: "recurring", startDate: "2027-03-12", endDate: "" }), { type: "recurring", startDate: "2027-03-12", endDate: "", dates: ["2027-03-12"] });
  assert.equal(D.upgrade({ type: "recurring", startDate: "2027-03-12", endDate: "2027-03-14" }).type, "days");
  assert.equal(D.upgrade({ type: "single", startDate: "2027-03-12", endDate: "2027-03-14" }).type, "days");
  assert.equal(D.upgrade<Partial<Draft>>({ startDate: "2027-03-12" }).type, "single");
  assert.deepEqual(D.upgrade({ type: "recurring", startDate: "2027-03-12", dates: [] }).dates, []); // emptied on purpose
});
test("each date has its own places, guests and arrivals", () => {
  const [one, two] = ["2027-03-13", "2027-03-20"];
  const f: G.AddForm = { ...G.EMPTY_ADD, name: "Asha", on: one, counts: { a: "8" } };
  let d = event({ guests: { ...EMPTY.guests, lists: [{ id: "l", name: "Press", limit: "", guests: [{ id: "g", name: "Ravi", email: "", plus: 0 }] }] } });
  assert.match(G.checkAdd({ ...f, on: "" }, d, NOW).on!, /date/);
  d = { ...d, guests: { ...d.guests, added: [G.toAdded(f, d, NOW)] } };
  assert.equal(G.leftOf(d, NOW, one).a, 2);
  assert.equal(G.leftOf(d, NOW, two).a, 10);
  assert.equal(G.leftOf(d, NOW).a, 12); // both dates still to come
  assert.match(G.checkAdd(f, d, NOW).tickets!, /Only 2/);
  assert.deepEqual(G.checkAdd({ ...f, on: two }, d, NOW), {});
  assert.deepEqual(G.door(d, NOW, two).map((p) => p.name), ["Ravi"]);
  const list = G.door(d, NOW, one).filter((p) => p.list);
  d = { ...d, guests: { ...d.guests, arrived: G.letIn({}, list, 1, NOW) } };
  assert.equal(G.door(d, NOW, one).find((p) => p.list)!.arrived, 1);
  assert.equal(G.door(d, NOW, two).find((p) => p.list)!.arrived, 0);
  assert.equal(G.door(d, NOW).find((p) => p.list)!.arrived, 1);
});
test("hand-added bookings keep the date they are coming on", () => {
  let d = event();
  for (const on of d.dates) d = { ...d, guests: { ...d.guests, added: [...d.guests.added, G.toAdded({ ...G.EMPTY_ADD, name: on, on, counts: { a: "1" } }, d, NOW)] } };
  assert.deepEqual([...new Set(G.bookings(d, NOW).map((r) => r.on))].sort(), d.dates);
});
test("a reminder goes out before every date", () => {
  const m = { ...G.newMail(), when: "before" as const, days: "2", made: "2027-01-01T10:00" };
  assert.equal(G.sendAt(m, event(), NOW), "2027-03-11T18:00");
  assert.equal(G.mailState(m, event(), "2027-03-12T12:00"), "scheduled");
  assert.equal(G.mailState(m, event(), "2027-03-19T12:00"), "sent");
});
