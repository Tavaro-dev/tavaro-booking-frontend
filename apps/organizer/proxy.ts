import { NextResponse, type NextRequest } from "next/server";
import { accessFresh, refreshStaffTokens, staffCookie, STAFF_ACCESS, STAFF_REFRESH } from "@tavaro/core/staff-session";

/** Renew the staff session before a page renders, so an active user is not signed out after 15 minutes. */
export async function proxy(request: NextRequest) {
  const access = request.cookies.get(STAFF_ACCESS)?.value;
  const refresh = request.cookies.get(STAFF_REFRESH)?.value;
  if (!refresh || accessFresh(access)) return NextResponse.next();

  const next = await refreshStaffTokens(refresh);
  if (!next) {
    const out = NextResponse.next();
    const clear = { path: "/", ...(process.env.COOKIE_DOMAIN ? { domain: process.env.COOKIE_DOMAIN } : {}) };
    out.cookies.delete({ name: STAFF_ACCESS, ...clear });
    out.cookies.delete({ name: STAFF_REFRESH, ...clear });
    return out;
  }

  request.cookies.set(STAFF_ACCESS, next.accessToken);
  request.cookies.set(STAFF_REFRESH, next.refreshToken);
  const out = NextResponse.next({ request });
  out.cookies.set(STAFF_ACCESS, next.accessToken, staffCookie());
  out.cookies.set(STAFF_REFRESH, next.refreshToken, staffCookie());
  return out;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
