import assert from "node:assert/strict";
import { test } from "node:test";
import { room } from "./room.ts";

const count = (x: ReturnType<typeof room>) => x.rows.flat().reduce((n, d) => { n[d.s]++; return n; }, [0, 0, 0, 0]);

test("one dot for every place, whatever the size", () => {
  assert.deepEqual(count(room(180, 96, 28, 12)), [96, 28, 12, 44]);
  for (const n of [1, 2, 7, 50, 400]) assert.equal(room(n, 0, 0, 0).rows.flat().length, n);
  assert.deepEqual(room(0, 0, 0, 0).rows, []);
  assert.deepEqual(room(NaN, 0, 0, 0).rows, []);
});

test("big rooms share dots, but one booking still shows and one free place is never hidden", () => {
  const big = room(5000, 1, 0, 0);
  assert.equal(big.each, 20);
  assert.deepEqual(count(big), [1, 0, 0, 249]);
  assert.equal(count(room(5000, 4999, 0, 0))[3], 1);
  assert.deepEqual(count(room(10, 10, 0, 0)), [10, 0, 0, 0]);
});

test("dots stay in the box and do not touch their neighbours", () => {
  for (const n of [20, 180, 400]) {
    const { rows, r } = room(n, 0, 0, 0);
    const all = rows.flat();
    assert.ok(all.every((d) => d.x - r >= 0 && d.x + r <= 600 && d.y - r >= 0 && d.y + r <= 315));
    all.forEach((p, i) => all.slice(i + 1).forEach((q) => assert.ok(Math.hypot(p.x - q.x, p.y - q.y) > 2 * r)));
  }
});
