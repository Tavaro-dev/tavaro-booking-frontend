/** Server-only client for booking-backend. Browsers never import this. */
import { cookies } from "next/headers";

export class OrderError extends Error {}

const ACCESS = "tavaro_staff";
const REFRESH = "tavaro_staff_rt";

type Envelope<T> = { success?: boolean; data?: T; error?: { message?: string } };

function apiUrl() {
  const url = process.env.BOOKING_API_URL;
  if (!url) throw new Error("BOOKING_API_URL is not set");
  return url.replace(/\/+$/, "");
}

function headers(extra: Record<string, string> = {}) {
  const key = process.env.BFF_INTERNAL_KEY;
  return {
    ...(key ? { "x-bff-key": key } : {}),
    ...extra,
  };
}

async function parse<T>(res: Response): Promise<T> {
  const text = await res.text();
  const body = text ? (JSON.parse(text) as Envelope<T> | T) : ({} as T);
  if (!res.ok) {
    const message =
      body && typeof body === "object" && "error" in body
        ? (body as Envelope<T>).error?.message
        : undefined;
    throw new OrderError(message || "Something went wrong on our side. Please try again.");
  }
  if (body && typeof body === "object" && "success" in body && "data" in body) {
    return (body as Envelope<T>).data as T;
  }
  return body as T;
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${apiUrl()}/api/v1${path}`, {
    ...init,
    headers: headers({
      ...(init.body && !(init.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
      ...(init.headers as Record<string, string> | undefined),
    }),
    cache: "no-store",
  });
  return parse<T>(res);
}

export async function apiRaw(path: string, init: RequestInit = {}) {
  return fetch(`${apiUrl()}/api/v1${path}`, {
    ...init,
    headers: headers(init.headers as Record<string, string> | undefined),
    cache: "no-store",
  });
}

async function refreshAccess(): Promise<string | undefined> {
  const jar = await cookies();
  const refreshToken = jar.get(REFRESH)?.value;
  if (!refreshToken) return undefined;
  try {
    const data = await api<{ accessToken: string; refreshToken: string }>("/auth/refresh", {
      method: "POST",
      body: JSON.stringify({ refreshToken }),
    });
    try {
      jar.set({ name: ACCESS, value: data.accessToken, httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", domain: process.env.COOKIE_DOMAIN || undefined });
      jar.set({ name: REFRESH, value: data.refreshToken, httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", domain: process.env.COOKIE_DOMAIN || undefined });
    } catch {
      // Server Components cannot always write cookies; the refreshed token still works for this request.
    }
    return data.accessToken;
  } catch {
    return undefined;
  }
}

export async function staffToken() {
  return (await cookies()).get(ACCESS)?.value;
}

export async function staffApi<T>(path: string, init: RequestInit = {}): Promise<T> {
  const send = (token: string) =>
    api<T>(path, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, ...(init.headers as Record<string, string> | undefined) },
    });
  const token = await staffToken();
  if (!token) throw new OrderError("Please sign in.");
  try {
    return await send(token);
  } catch (error) {
    if (!(error instanceof OrderError)) throw error;
    const next = await refreshAccess();
    if (!next) throw error;
    return send(next);
  }
}

export async function staffRaw(path: string, init: RequestInit = {}) {
  const token = (await staffToken()) ?? (await refreshAccess());
  if (!token) throw new OrderError("Please sign in.");
  return apiRaw(path, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init.headers as Record<string, string> | undefined) },
  });
}

export { ACCESS as STAFF_COOKIE, REFRESH as STAFF_REFRESH_COOKIE };
