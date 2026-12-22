import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getStaff, type Staff } from "@tavaro/core/auth";

export const COOKIE = "tavaro_gate";

/** Who is signed in. Any member of staff may work the gate. */
export const maybeStaff = cache(async (): Promise<Staff | undefined> => {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? getStaff(token) : undefined;
});

export async function requireStaff(): Promise<Staff> {
  return (await maybeStaff()) ?? redirect("/login");
}
