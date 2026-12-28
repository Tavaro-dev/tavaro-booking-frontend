import assert from "node:assert/strict";
import { test } from "node:test";
import { EMPTY } from "./draft.ts";
import { saver, type Answer, type Sent } from "./saver.ts";

const d = (title: string, cover = "") => ({ ...EMPTY, title, cover });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** A booking system that answers from a list, then with the next version. */
function setUp(answers: (Answer | Error)[] = []) {
  const [sent, states, first]: [Sent[], string[], string[]] = [[], [], []];
  const s = saver(async (x) => {
    sent.push(x);
    await sleep(5);
    const a = answers.shift() ?? { id: x.id ?? "new", version: (x.version ?? 0) + 1 };
    if (a instanceof Error) throw a;
    return a;
  }, (x) => states.push(x), (id) => first.push(id), 5, 10);
  return { s, sent, states, first, titles: () => sent.map((x) => JSON.parse(x.data).title) };
}

test("typing is sent once it stops, and then only what is newer", async () => {
  const { s, sent, first, titles } = setUp();
  s.save(d("A")); s.save(d("AB"));
  const one = s.flush();
  s.save(d("ABC")); // typed while the first save was on its way
  await one;
  await s.flush();
  assert.deepEqual([titles(), first], [["AB", "ABC"], ["new"]]);
  assert.deepEqual(sent.map((x) => [x.id, x.version]), [[undefined, undefined], ["new", 1]]);
  assert.equal(s.unsaved(), false);
});
test("the photo goes only when it changed", async () => {
  const { s, sent } = setUp();
  for (const x of [d("A", "p1"), d("B", "p1"), d("C")]) { s.save(x); await s.flush(); }
  assert.deepEqual(sent.map((x) => x.cover), ["p1", undefined, ""]);
});
test("a save that failed is tried again by itself", async () => {
  const { s, states, titles } = setUp([new Error("offline"), { error: "Busy.", conflict: false }]);
  s.save(d("A"));
  await s.flush();
  assert.equal(s.unsaved(), true);
  await sleep(120);
  assert.deepEqual([titles(), states.at(-1), s.unsaved()], [["A", "A", "A"], "yes", false]);
});
test("a teammate's change is not written over until someone says so", async () => {
  const { s, sent, states } = setUp([{ error: "Someone else changed this.", conflict: true }]);
  s.opened({ id: "x", version: 3, cover: "" });
  s.save(d("Mine"));
  await s.flush();
  s.save(d("Mine too"));
  await sleep(40);
  assert.deepEqual([sent.length, states.at(-1), s.unsaved()], [1, "conflict", true]);
  await s.replace({ id: "x", version: 4, cover: "" });
  assert.deepEqual([sent[1].version, JSON.parse(sent[1].data).title, states.at(-1)], [4, "Mine too", "yes"]);
});
