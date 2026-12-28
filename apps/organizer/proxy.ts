import { NextResponse, type NextRequest } from "next/server";
import { accessFresh, guestIp, refreshStaffTokens, staffCookie, STAFF_ACCESS, STAFF_REFRESH } from "@tavaro/core/staff-session";

/** Renew the staff session before a page renders, so an active user is not signed out after 15 minutes. */
export async function proxy(request: NextRequest) {
  const access = request.cookies.get(STAFF_ACCESS)?.value;
  const refresh = request.cookies.get(STAFF_REFRESH)?.value;
  // Before the loading screen starts, so a visitor gets a real redirect. The pages still check who it is.
  if (!refresh && !access && request.method === "GET" && !/^\/(login$|api\/)/.test(request.nextUrl.pathname)) return NextResponse.redirect(new URL("/login", request.url));
  if (!refresh || accessFresh(access)) return NextResponse.next();

  const next = await refreshStaffTokens(refresh, guestIp(request.headers.get("x-forwarded-for")));
  if (!next) {
    // Keep the cookies. A failed refresh can be a race or a brief API outage, and wiping them signs the user out.
    return NextResponse.next();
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
