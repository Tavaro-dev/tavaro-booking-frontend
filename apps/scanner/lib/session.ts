import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getStaff, type Staff } from "@tavaro/core/auth";

export const COOKIE = "tavaro_staff"; // the same in the organizer and the scanner, so one sign in opens both
/** On the server the apps sit on different subdomains, so the cookie needs their shared domain. Locally it is already shared. */
export const COOKIE_SCOPE = { name: COOKIE, path: "/", domain: process.env.COOKIE_DOMAIN || undefined };
/** Staff sign in on the organizer, which sends them back here. */
export const LOGIN_URL = `${process.env.ORGANIZER_URL || (process.env.NODE_ENV === "production" ? "https://organizer.tavaro.in" : "http://localhost:3012")}/login?to=scanner`;

/** Who is signed in. Any member of staff may work the gate. */
export const maybeStaff = cache(async (): Promise<Staff | undefined> => {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? getStaff(token) : undefined;
});

export async function requireStaff(): Promise<Staff> {
  return (await maybeStaff()) ?? redirect("/login");
}
