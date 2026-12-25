import assert from "node:assert/strict";
import { test } from "node:test";
import { pageOf, rowsOf } from "./rows.ts";

test("rows stay between 5 and 500, and start at 10", () => {
  assert.deepEqual([null, "", "abc", "3", "-20", "5", "10", "25", "25.9", "9999"].map(rowsOf), [10, 10, 10, 5, 5, 5, 10, 25, 25, 500]);
});

test("a page holds its share of the list, and the last one what is left", () => {
  assert.deepEqual(pageOf(11, 10, 0), { page: 0, pages: 2, from: 0, to: 10 });
  assert.deepEqual(pageOf(11, 10, 1), { page: 1, pages: 2, from: 10, to: 11 });
  assert.deepEqual(pageOf(11, 20, 1), { page: 0, pages: 1, from: 0, to: 11 }, "the list got shorter than the page it was on");
  assert.deepEqual(pageOf(0, 10, 0), { page: 0, pages: 1, from: 0, to: 0 });
});
