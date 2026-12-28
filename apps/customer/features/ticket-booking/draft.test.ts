import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { dropDraft, keepDraft, readDraft, type Draft } from "./draft.ts";

const kept = new Map<string, string>();
const storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
beforeEach(() => { kept.clear(); Object.assign(globalThis, { sessionStorage: storage }); });

const draft: Draft = { eventId: "gala", slotId: "s", counts: { a: 2 }, amounts: {}, extras: [], code: "VIP", details: { name: "Asha", email: "a@example.com", phone: "", address: "", city: "", state: "", postal: "" }, given: [] };

test("what a guest chose comes back for the same event only", () => {
  keepDraft(draft);
  assert.deepEqual(readDraft("gala"), draft);
  assert.equal(readDraft("other"), undefined);
  dropDraft();
  assert.equal(readDraft("gala"), undefined);
});
test("a browser that keeps nothing, or something broken, never stops a booking", () => {
  kept.set("tavaro:draft", "{not json");
  assert.equal(readDraft("gala"), undefined);
  Object.assign(globalThis, { sessionStorage: { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("full"); }, removeItem() { throw new Error("blocked"); } } });
  keepDraft(draft);
  dropDraft();
  assert.equal(readDraft("gala"), undefined);
});
