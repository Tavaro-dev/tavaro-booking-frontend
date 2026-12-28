/** Server-only client for booking-backend. Browsers never import this. */
import { cache } from "react";
import { cookies, headers as incoming } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { accessFresh, guestIp, refreshStaffTokens, staffCookie, STAFF_ACCESS as ACCESS, STAFF_REFRESH as REFRESH } from "./staff-session.ts";

export class OrderError extends Error {
  /** What booking-backend answered with, or 0 when it wasn't asked. */
  readonly status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.status = status;
  }
}
/** booking-backend's limit was reached. Not an OrderError, so it is never taken for "wrong password" or "not on sale". */
export class BusyError extends Error {
  constructor() {
    super("Too many tries just now. Please wait a minute and try again.");
  }
}

type Envelope<T> = { success?: boolean; data?: T; error?: { message?: string } };
type Held = { access?: string; refresh?: string };

const AUTH = new Set(["Invalid or expired token", "Authentication required"]);
const held = cache((): Held => ({}));

function apiUrl() {
  const url = process.env.BOOKING_API_URL;
  if (!url) throw new Error("BOOKING_API_URL is not set");
  return url.replace(/\/+$/, "");
}

/** Who is asking, so booking-backend limits each guest and not the whole site. Empty outside a request, as in a build. */
async function askedBy() {
  try {
    return guestIp((await incoming()).get("x-forwarded-for"));
  } catch (e) {
    unstable_rethrow(e);
    return "";
  }
}

async function headers(extra: Record<string, string> = {}) {
  const key = process.env.BFF_INTERNAL_KEY;
  const ip = await askedBy();
  return {
    ...(key ? { "x-bff-key": key } : {}),
    ...(ip ? { "x-guest-ip": ip } : {}),
    ...extra,
  };
}

async function parse<T>(res: Response): Promise<T> {
  if (res.status === 429) throw new BusyError();
  // Our own trouble, so never taken for "not found" or "wrong password" either.
  if (res.status >= 500) throw new Error(`booking-backend answered ${res.status}`);
  const text = await res.text();
  const body = text ? (JSON.parse(text) as Envelope<T> | T) : ({} as T);
  if (!res.ok) {
    const message =
      body && typeof body === "object" && "error" in body
        ? (body as Envelope<T>).error?.message
        : undefined;
    throw new OrderError(message || "Something went wrong on our side. Please try again.", res.status);
  }
  if (body && typeof body === "object" && "success" in body && "data" in body) {
    return (body as Envelope<T>).data as T;
  }
  return body as T;
}

/** How long to wait for an answer: a page must say something is wrong, not load for ever. Photos and long files get more. */
const limit = (ms: number) => AbortSignal.timeout(ms);
const QUICK = 20_000;
const LONG = 60_000;

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${apiUrl()}/api/v1${path}`, {
    signal: limit(init.body instanceof FormData ? LONG : QUICK),
    ...init,
    headers: await headers({
      ...(init.body && !(init.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
      ...(init.headers as Record<string, string> | undefined),
    }),
    cache: "no-store",
  });
  return parse<T>(res);
}

export async function apiRaw(path: string, init: RequestInit = {}) {
  return fetch(`${apiUrl()}/api/v1${path}`, {
    signal: limit(LONG),
    ...init,
    headers: await headers(init.headers as Record<string, string> | undefined),
    cache: "no-store",
  });
}

async function jarTokens() {
  const jar = await cookies();
  const slot = held();
  return {
    jar,
    access: slot.access ?? jar.get(ACCESS)?.value,
    refresh: slot.refresh ?? jar.get(REFRESH)?.value,
  };
}

function cookiesWritable(jar: Awaited<ReturnType<typeof cookies>>) {
  try {
    const refresh = jar.get(REFRESH)?.value;
    if (!refresh) return false;
    jar.set({ name: REFRESH, value: refresh, ...staffCookie() });
    return true;
  } catch {
    // Server Components cannot write cookies. Rotating here would replace the refresh token
    // without saving it, and the next visit would look like a stolen session.
    return false;
  }
}

async function refreshAccess(): Promise<string | undefined> {
  const { jar, refresh } = await jarTokens();
  if (!refresh) return undefined;
  if (!cookiesWritable(jar)) return undefined;
  const data = await refreshStaffTokens(refresh, await askedBy());
  if (!data) return undefined;
  const slot = held();
  slot.access = data.accessToken;
  slot.refresh = data.refreshToken;
  jar.set({ name: ACCESS, value: data.accessToken, ...staffCookie() });
  jar.set({ name: REFRESH, value: data.refreshToken, ...staffCookie() });
  return data.accessToken;
}

export async function staffToken() {
  return (await jarTokens()).access;
}

/** A usable access token. Refreshes first when the current one is missing or about to expire. */
export async function staffSession() {
  const token = await staffToken();
  if (accessFresh(token)) return token;
  return (await refreshAccess()) ?? token;
}

export async function staffApi<T>(path: string, init: RequestInit = {}): Promise<T> {
  const send = (token: string) =>
    api<T>(path, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, ...(init.headers as Record<string, string> | undefined) },
    });
  const token = await staffSession();
  if (!token) throw new OrderError("Please sign in.");
  try {
    return await send(token);
  } catch (error) {
    if (!(error instanceof OrderError) || !AUTH.has(error.message)) throw error;
    const next = await refreshAccess();
    if (!next) throw error;
    return send(next);
  }
}

export async function staffRaw(path: string, init: RequestInit = {}) {
  const token = (await staffSession()) ?? (await refreshAccess());
  if (!token) throw new OrderError("Please sign in.");
  return apiRaw(path, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init.headers as Record<string, string> | undefined) },
  });
}

export { ACCESS as STAFF_COOKIE, REFRESH as STAFF_REFRESH_COOKIE };
