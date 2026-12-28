import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import { registerHooks } from "node:module";

// Node wants the file name that Next's own bundler adds.
registerHooks({ resolve: (name, context, next) => next(/^next\/\w+$/.test(name) ? `${name}.js` : name, context) });
const { openEvent } = await import("../src/access.ts");
const { api, BusyError, OrderError } = await import("../src/api.ts");
const { getStaff, signIn } = await import("../src/auth.ts");
const { getEvents } = await import("../src/events.ts");
const { getOrder } = await import("../src/orders.ts");
const { guestIp, refreshStaffTokens } = await import("../src/staff-session.ts");

let server: Server, status = 200, got: IncomingHttpHeaders = {};

before(async () => {
  server = createServer((req, res) => {
    got = req.headers;
    res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify({ success: false, error: { message: "ThrottlerException: Too Many Requests" } }));
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  process.env.BOOKING_API_URL = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
after(() => server.close());

test("the guest's address is the one our own proxy added, never one the guest typed", () => {
  assert.equal(guestIp("49.43.1.2"), "49.43.1.2");
  assert.equal(guestIp("1.1.1.1, 49.43.1.2"), "49.43.1.2");
  assert.equal(guestIp(null), "");
});

test("renewing a sign-in says whose it is", async () => {
  await refreshStaffTokens("token", "49.43.1.2");
  assert.equal(got["x-guest-ip"], "49.43.1.2");
});

test("a limit is told apart from a wrong password and from an event that is not on sale", async () => {
  status = 429;
  await assert.rejects(openEvent("party", "moonlight"), BusyError);
  await assert.rejects(getOrder("token"), BusyError);
  await assert.rejects(getEvents(), BusyError);
  status = 400;
  assert.equal(await openEvent("party", "wrong"), undefined);
  assert.deepEqual(await getEvents(), []);
  await assert.rejects(api("/x"), OrderError);
});

test("our own trouble is never taken for a wrong password, a missing booking or an event that is not on sale", async () => {
  for (status of [500, 503]) {
    for (const ask of [() => signIn("a@x.in", "right"), () => openEvent("party", "moonlight"), () => getOrder("token"), () => getEvents(), () => getStaff("token")]) {
      await assert.rejects(ask(), (e) => !(e instanceof OrderError) && !(e instanceof BusyError));
    }
  }
  status = 401;
  assert.equal(await signIn("a@x.in", "wrong"), undefined);
  status = 404;
  assert.equal(await getOrder("token"), undefined);
});
