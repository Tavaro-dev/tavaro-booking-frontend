import assert from "node:assert/strict";
import { test } from "node:test";
import type { Draft } from "../components/EventBuilder.tsx";
import * as O from "./options.ts";
import { EMPTY_PUBLISHING } from "./publish.ts";
import { EMPTY_SETUP, newTicket } from "./tickets.ts";

const NOW = "2026-12-22T12:00";
const q = (part: Partial<O.Question>): O.Question => ({ ...O.newQuestion("Food"), ...part });
const a = { ...newTicket("paid"), id: "a", name: "A", price: "500" };
const b = { ...newTicket("paid"), id: "b", name: "B", price: "900", admits: "2" };
const draft = (options: O.Options) => ({ startDate: "2027-01-31", startTime: "18:00", setup: { ...EMPTY_SETUP, tickets: [a, b] }, pub: EMPTY_PUBLISHING, options }) as unknown as Draft;
const E = O.EMPTY_OPTIONS;

test("question checks", () => {
  const list = [q({ id: "1", text: "Company" })];
  const bad = (part: Partial<O.Question>) => O.checkQuestion(q(part), list) !== "";
  assert.ok(bad({ text: " " }) && bad({ text: "company " }) && bad({ text: "Your card number" }) && bad({ text: "Email password" }));
  assert.ok(bad({ kind: "one", choices: ["x"] }) && bad({ kind: "many", choices: ["x", "X"] }) && bad({ all: false }));
  assert.ok(!bad({ text: "Do you have a member card?" }) && !bad({ kind: "one", choices: ["x", "y"] }) && !O.checkQuestion(list[0], list));
  assert.ok(O.LIBRARY.every((r) => !O.checkQuestion(O.newQuestion("", r), [])));
});
test("search offers what is not used yet, and says what checkout already asks", () => {
  assert.ok(O.find("veg", []).ready.some((r) => r.text === "Food preference"));
  assert.ok(!O.find("veg", [q({ text: "food preference" })]).ready.length);
  assert.deepEqual([O.find("phone", []).always, O.find("Phone number", []).always, O.find("company", []).always], [true, true, false]);
});
test("moving skips questions asked at the other time", () => {
  const list = [q({ id: "1" }), q({ id: "2", when: "before" }), q({ id: "3" })];
  assert.deepEqual(O.move(list, "3", -1).map((x) => x.id), ["3", "2", "1"]);
  assert.equal(O.move(list, "2", 1), list);
});
test("time to complete grows with the form", () => {
  assert.deepEqual([O.minutesFor([]), O.minutesFor([q({})]), O.minutesFor([q({ kind: "long" }), q({ kind: "long" })])], [1, 2, 3]);
});
test("answers: one a booking or one a person, only for the right ticket, and they add up", () => {
  const questions = [q({ id: "1", kind: "one", choices: ["x", "y"], required: true }), q({ id: "2", all: false, to: ["a"] })];
  const buyers = O.sampleAnswers(draft({ ...E, form: { ...E.form, questions } }), NOW);
  const guests = O.sampleAnswers(draft({ ...E, form: { ...E.form, questions, who: "each" } }), NOW);
  assert.ok(buyers.length > 0 && guests.length > buyers.length);
  assert.ok(buyers.every((r) => (r.values[1] === null) === (r.ticket === "B")));
  assert.equal(O.tally(questions[0], buyers.map((r) => r.values[0])).reduce((n, x) => n + x[1], 0), buyers.length);
});
test("the waitlist follows the tickets' own switch", () => {
  const s = { ...EMPTY_SETUP, tickets: [a, { ...b, waitlist: true }] };
  assert.deepEqual([O.waitMode(E, EMPTY_SETUP), O.waitMode(E, s), O.waitMode({ ...E, waitlist: { ...E.waitlist, event: true } }, s)], ["off", "tickets", "event"]);
  const w = (part: object) => Object.keys(O.waitProblems({ ...E, waitlist: { ...E.waitlist, event: true, ...part } }, s));
  assert.deepEqual([w({}), w({ max: "0" }), w({ each: "11" }), w({ hours: "0", minutes: "10" }), w({ hours: "x" })], [[], ["max"], ["each"], ["time"], ["time"]]);
  assert.equal(O.offerEnds("2026-12-22T22:30", { ...E.waitlist, hours: "3", minutes: "15" }), "2026-12-23T01:45");
  const people = O.sampleWaiting({ ...draft({ ...E, waitlist: { ...E.waitlist, max: "3" } }), setup: s });
  assert.deepEqual([people.length, people.every((p) => p.ticket === "B" && p.count === 1)], [3, true]);
});
