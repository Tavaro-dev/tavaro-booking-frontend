import { test } from "node:test";
import assert from "node:assert/strict";
import { accessFresh } from "../src/staff-session.ts";

const token = (exp: number) => `x.${Buffer.from(JSON.stringify({ exp })).toString("base64url")}.y`;

test("an access token is fresh until a minute before it expires", () => {
  const now = Math.floor(Date.now() / 1000);
  assert.equal(accessFresh(token(now + 120)), true);
  assert.equal(accessFresh(token(now + 30)), false);
  assert.equal(accessFresh(token(now - 10)), false);
  assert.equal(accessFresh(undefined), false);
  assert.equal(accessFresh("not-a-token"), false);
});
