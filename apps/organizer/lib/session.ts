import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getStaff, type Staff } from "@tavaro/core/auth";
import type { Role } from "@tavaro/core/rules";

export const COOKIE = "tavaro_staff";

const current = cache(async (): Promise<Staff | undefined> => {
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
