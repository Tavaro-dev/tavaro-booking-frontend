import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getStaff, type Staff } from "@tavaro/core/auth";
import type { Role } from "@tavaro/core/rules";

export const COOKIE = "tavaro_staff"; // the same in the organizer and the scanner, so one sign in opens both
/** On the server the apps sit on different subdomains, so the cookie needs their shared domain. Locally it is already shared. */
export const COOKIE_SCOPE = { name: COOKIE, path: "/", domain: process.env.COOKIE_DOMAIN || undefined };
export const SCANNER_URL = process.env.SCANNER_URL || (process.env.NODE_ENV === "production" ? "https://scan.tavaro.in" : "http://localhost:3013");

/** Anyone signed in, door staff included. Only the login page needs this. */
export const current = cache(async (): Promise<Staff | undefined> => {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? getStaff(token) : undefined;
});

/** Who is signed in, for the header. Every page, action and download must call requireStaff instead. */
export async function maybeStaff() {
  const staff = await current();
  return staff && staff.role !== "gate" ? staff : undefined;
}

/** Gate staff only have the scanner. An admin can do everything an organizer can. */
export async function requireStaff(role: Exclude<Role, "gate"> = "organizer"): Promise<Staff> {
  const staff = await maybeStaff();
  if (!staff) redirect("/login");
  if (role === "admin" && staff.role !== "admin") redirect("/");
  return staff;
}
