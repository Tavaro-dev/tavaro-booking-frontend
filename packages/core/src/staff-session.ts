/** Shared staff-session helpers. Safe to import from Next.js proxy: no next/headers. */

export const STAFF_ACCESS = "tavaro_staff";
export const STAFF_REFRESH = "tavaro_staff_rt";

const SKEW_SECONDS = 60;
type RefreshResult = { accessToken: string; refreshToken: string } | undefined;
const refreshStore = globalThis as { __tavaroStaffRefresh?: Map<string, Promise<RefreshResult>> };
const pending = (refreshStore.__tavaroStaffRefresh ??= new Map());

type Envelope<T> = { success?: boolean; data?: T; error?: { message?: string } };

function apiUrl() {
  const url = process.env.BOOKING_API_URL;
  if (!url) throw new Error("BOOKING_API_URL is not set");
  return url.replace(/\/+$/, "");
}

/** The guest's address, from x-forwarded-for. Our own proxy adds the last one, a guest can type any before it. */
export const guestIp = (forwarded: string | null | undefined) => forwarded?.split(",").at(-1)?.trim() ?? "";

/** True when the access token is present and not about to expire. The backend still verifies it. */
export function accessFresh(token: string | undefined, skewSeconds = SKEW_SECONDS): boolean {
  if (!token) return false;
  try {
    const payload = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString()) as { exp?: number };
    return typeof payload.exp === "number" && payload.exp * 1000 - Date.now() > skewSeconds * 1000;
  } catch {
    return false;
  }
}

export function staffCookie() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    ...(process.env.COOKIE_DOMAIN ? { domain: process.env.COOKIE_DOMAIN } : {}),
    maxAge: 7 * 24 * 60 * 60,
  };
}

/** One in-flight refresh per token, so two requests at once do not rotate it twice. */
export function refreshStaffTokens(refreshToken: string, ip = "") {
  const existing = pending.get(refreshToken);
  if (existing) return existing;
  const work = renew(refreshToken, ip).finally(() => pending.delete(refreshToken));
  pending.set(refreshToken, work);
  return work;
}

async function renew(refreshToken: string, ip: string) {
  const key = process.env.BFF_INTERNAL_KEY;
  try {
    const res = await fetch(`${apiUrl()}/api/v1/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(key ? { "x-bff-key": key } : {}), ...(ip ? { "x-guest-ip": ip } : {}) },
      body: JSON.stringify({ refreshToken }),
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
    const text = await res.text();
    const body = text ? (JSON.parse(text) as Envelope<{ accessToken: string; refreshToken: string }>) : {};
    const data = body && typeof body === "object" && "data" in body ? body.data : (body as { accessToken?: string; refreshToken?: string });
    if (!res.ok || !data?.accessToken || !data.refreshToken) return undefined;
    return { accessToken: data.accessToken, refreshToken: data.refreshToken };
  } catch {
    return undefined;
  }
}
