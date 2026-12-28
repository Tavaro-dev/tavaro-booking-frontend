/** Scanner HTTP server: Next handles pages, this process upgrades the gate live socket. */
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { parse } from "node:url";
import { fileURLToPath } from "node:url";
import nextEnv from "@next/env";
import next from "next";
import { WebSocket, WebSocketServer } from "ws";

const dir = fileURLToPath(new URL(".", import.meta.url));
nextEnv.loadEnvConfig(dir);

const dev = process.env.NODE_ENV !== "production";
const port = Number(process.env.PORT || 3013);
const hostname = process.env.HOSTNAME || "0.0.0.0";
// The Docker image leaves out what Next needs to read next.config, so it is given the built one, as Next's own server.js does.
const built = fileURLToPath(new URL(".next/required-server-files.json", import.meta.url));
if (!dev && existsSync(built)) process.env.__NEXT_PRIVATE_STANDALONE_CONFIG = JSON.stringify(JSON.parse(readFileSync(built, "utf8")).config);
const app = next({ dev, dir, hostname, port });
const handle = app.getRequestHandler();
const live = new WebSocketServer({ noServer: true });

function cookie(header, name) {
  for (const part of String(header ?? "").split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return "";
}

function apiUrl() {
  const url = process.env.BOOKING_API_URL;
  if (!url) throw new Error("BOOKING_API_URL is not set");
  return url.replace(/\/+$/, "");
}

function backendHeaders(token) {
  const key = process.env.BFF_INTERNAL_KEY;
  return {
    Authorization: `Bearer ${token}`,
    ...(key ? { "x-bff-key": key } : {}),
  };
}

async function staffToken(req) {
  const token = cookie(req.headers.cookie, "tavaro_staff");
  if (!token) return "";
  const res = await fetch(`${apiUrl()}/api/v1/store/me`, {
    headers: backendHeaders(token),
    cache: "no-store",
  });
  return res.ok ? token : "";
}

function backendLiveUrl() {
  return `${apiUrl().replace(/^http/, "ws")}/api/v1/store/gate/live`;
}

live.on("connection", (browser, _req, slotId, token) => {
  const upstream = new WebSocket(backendLiveUrl(), { headers: backendHeaders(token) });
  const close = () => {
    if (browser.readyState === WebSocket.OPEN) browser.close();
    if (upstream.readyState === WebSocket.OPEN) upstream.close();
  };
  upstream.on("open", () => {
    upstream.send(JSON.stringify({ slotId }));
  });
  upstream.on("message", (data) => {
    if (browser.readyState === WebSocket.OPEN) browser.send(data.toString());
  });
  upstream.on("close", close);
  upstream.on("error", close);
  browser.on("close", () => {
    if (upstream.readyState === WebSocket.OPEN) upstream.close();
  });
  browser.on("error", close);
});

await app.prepare();
const server = createServer((req, res) => {
  handle(req, res, parse(req.url ?? "/", true));
});

server.on("upgrade", (req, socket, head) => {
  const { pathname } = parse(req.url ?? "/", true);
  const match = /^\/api\/gate\/([0-9a-f-]{36})\/live$/i.exec(pathname ?? "");
  if (!match) {
    app.getUpgradeHandler()(req, socket, head);
    return;
  }
  void staffToken(req)
    .then((token) => {
      if (!token) {
        socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
        socket.destroy();
        return;
      }
      live.handleUpgrade(req, socket, head, (browser) => {
        live.emit("connection", browser, req, match[1], token);
      });
    })
    .catch(() => {
      socket.destroy();
    });
});

server.listen(port, hostname, () => {
  console.log(`Scanner ready on http://${hostname}:${port}`);
});
