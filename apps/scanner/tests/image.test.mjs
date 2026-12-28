/** Starts the scanner from only the files its Docker image has. Needs a build first: npm run test:image */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { after, before, test } from "node:test";
import { WebSocket, WebSocketServer } from "ws";

const app = fileURLToPath(new URL("..", import.meta.url));
const SLOT = "01a2a91a-bc53-7799-b8fa-99b4651118cf";
const listen = (server) => new Promise((done) => server.listen(0, "127.0.0.1", () => done(server.address().port)));
let image, scanner, backend, site, log = "";

before(async () => {
  assert.ok(existsSync(join(app, ".next/standalone")), "Build the scanner first");
  // The same copies as the `scanner` part of the Dockerfile.
  image = mkdtempSync(join(tmpdir(), "scanner-"));
  cpSync(join(app, ".next/standalone"), image, { recursive: true });
  cpSync(join(app, ".next/static"), join(image, "apps/scanner/.next/static"), { recursive: true });
  cpSync(join(app, "live.mjs"), join(image, "apps/scanner/live.mjs"));
  cpSync(join(app, "../../node_modules/ws"), join(image, "node_modules/ws"), { recursive: true });

  // Stands in for booking-backend: one member of staff, and a gate that says how many are in.
  backend = createServer((req, res) => res.writeHead(req.headers.authorization === "Bearer good" ? 200 : 401, { "content-type": "application/json" }).end("{}"));
  const gate = new WebSocketServer({ server: backend, path: "/api/v1/store/gate/live" });
  gate.on("connection", (socket) => socket.on("message", (raw) => socket.send(JSON.stringify({ type: "count", for: JSON.parse(raw).slotId }))));
  const api = await listen(backend);

  const spare = createServer();
  const port = await listen(spare);
  await new Promise((done) => spare.close(done));
  site = `127.0.0.1:${port}`;
  scanner = spawn(process.execPath, ["apps/scanner/live.mjs"], { cwd: image, env: { ...process.env, NODE_ENV: "production", PORT: String(port), HOSTNAME: "127.0.0.1", BOOKING_API_URL: `http://127.0.0.1:${api}` } });
  for (const out of [scanner.stdout, scanner.stderr]) out.on("data", (text) => { log += text; });
  for (let n = 0; n < 150 && !log.includes("Scanner ready") && scanner.exitCode === null; n++) await new Promise((done) => setTimeout(done, 200));
  assert.match(log, /Scanner ready/, log);
});
after(async () => {
  if (scanner && scanner.exitCode === null) { const gone = new Promise((done) => scanner.once("exit", done)); scanner.kill(); await gone; }
  backend?.closeAllConnections();
  backend?.close();
  if (image) rmSync(image, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

test("answers, and sends someone who isn't signed in to sign in", async () => {
  const res = await fetch(`http://${site}/`, { redirect: "manual" });
  assert.ok([302, 303, 307].includes(res.status), `${res.status} ${log}`);
  assert.equal(res.headers.get("x-content-type-options"), "nosniff"); // next.config is in force
});

const watch = (cookie) => new Promise((done) => {
  const socket = new WebSocket(`ws://${site}/api/gate/${SLOT}/live`, { headers: { cookie } });
  socket.on("message", (raw) => { done(JSON.parse(raw)); socket.close(); });
  socket.on("error", (e) => done(e.message));
});
test("passes the live gate count on to staff only", async () => {
  assert.deepEqual(await watch("tavaro_staff=good"), { type: "count", for: SLOT });
  assert.match(await watch("tavaro_staff=bad"), /401/);
});
