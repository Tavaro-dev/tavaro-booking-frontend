import assert from "node:assert/strict";
import { test } from "node:test";
import type { Question } from "@tavaro/core/offer";
import { answerColumns, answersOf } from "./answers.ts";

const q = (id: string, part: Partial<Question> = {}): Question => ({ id, text: id, kind: "one", choices: ["None", "1", "2"], required: false, when: "before", to: null, ...part });
const book = (status: "paid" | "refunded", ...answers: [string, string, number?][]) => ({ status, answers: answers.map(([id, value, n = 0]) => ({ id, n, question: id, value })) });
const counts = (x: { groups: [string, unknown[]][] | null }) => x.groups && x.groups.map(([name, who]) => [name, who.length]);

test("every choice is counted, in the form's order", () => {
  const [a] = answersOf([q("kids")], [book("paid", ["kids", "2"]), book("paid", ["kids", "2"]), book("paid", ["kids", "None"]), book("paid")]);
  assert.deepEqual(counts(a), [["None", 1], ["1", 0], ["2", 2]]);
  assert.deepEqual([a.answered, a.of, a.list.length], [3, 4, 3]);
});
test("refunded bookings are not counted", () => {
  const [a] = answersOf([q("kids")], [book("refunded", ["kids", "2"]), book("paid", ["kids", "1"])]);
  assert.deepEqual([counts(a), a.answered, a.of], [[["None", 0], ["1", 1], ["2", 0]], 1, 1]);
});
test("each choice has the bookings behind it, and those who said nothing are apart", () => {
  const [veg, both, none] = [book("paid", ["food", "Veg"]), book("paid", ["food", "Veg, Jain"]), book("paid")];
  const [a] = answersOf([q("food", { kind: "many", choices: ["Veg", "Jain"] })], [veg, both, none, book("refunded")]);
  assert.deepEqual(a.groups?.map(([, who]) => who.map((x) => x.booking)), [[veg, both], [both]]);
  assert.deepEqual(a.quiet, [none]);
});
test("nobody is chased for a question only some tickets get", () => {
  assert.deepEqual(answersOf([q("note", { to: ["vip"] })], [book("paid")])[0].quiet, []);
});
test("one booking with an answer for each ticket is one booking", () => {
  const [a] = answersOf([q("kids")], [book("paid", ["kids", "1", 0], ["kids", "2", 1])]);
  assert.deepEqual([a.answered, a.list.length], [1, 2]);
});
test("choices with a comma stay whole when guests pick several", () => {
  const [a] = answersOf([q("food", { kind: "many", choices: ["Veg", "Veg, spicy", "Jain"] })], [book("paid", ["food", "Veg, spicy, Jain"]), book("paid", ["food", "Veg"])]);
  assert.deepEqual(counts(a), [["Veg", 1], ["Veg, spicy", 1], ["Jain", 1]]);
});
test("answers outlive a renamed choice and a removed question", () => {
  const [a, old] = answersOf([q("kids")], [book("paid", ["kids", "3 or more"], ["gone", "Hello"])]);
  assert.deepEqual(counts(a)?.at(-1), ["3 or more", 1]);
  assert.deepEqual([old.text, old.gone, counts(old), old.list[0].value], ["gone", true, null, "Hello"]);
});
test("written answers are listed, not counted; some questions are only for some tickets", () => {
  const [a] = answersOf([q("note", { kind: "short", choices: [], to: ["vip"] })], [book("paid")]);
  assert.deepEqual([counts(a), a.of, a.answered], [null, null, 0]);
});
test("a column for each question, with every ticket's answer", () => {
  const { heads, cells } = answerColumns([book("paid", ["kids", "1"]), book("refunded", ["food", "Veg", 0], ["food", "Jain", 1])]);
  assert.deepEqual(heads, ["kids", "food"]);
  assert.deepEqual(cells(book("paid", ["food", "Veg", 0], ["food", "Jain", 1])), ["", "Ticket 1: Veg; Ticket 2: Jain"]);
  assert.deepEqual(cells(book("paid", ["kids", "1"])), ["1", ""]);
});
