"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { changePassword, signOut } from "@tavaro/core/auth";
import { BusyError, OrderError } from "@tavaro/core/orders";
import type { Result } from "@tavaro/ui/ActionForm";
import { LOGIN_URL, COOKIE, COOKIE_SCOPE, requireStaff } from "@/lib/session";

const text = (form: FormData, name: string) => String(form.get(name) ?? "");

export async function signOutAction() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await signOut(token);
  jar.delete(COOKIE_SCOPE);
  jar.delete({ name: "tavaro_staff_rt", path: COOKIE_SCOPE.path, domain: COOKIE_SCOPE.domain });
  redirect("/login");
}

export async function changePasswordAction(_: Result, form: FormData): Promise<Result> {
  const me = await requireStaff();
  if (text(form, "next") !== text(form, "again")) return { error: "The two new passwords don't match." };
  try {
    await changePassword(me.id, text(form, "current"), text(form, "next"));
  } catch (e) {
    if (e instanceof OrderError || e instanceof BusyError) return { error: e.message };
    throw e;
  }
  redirect(`${LOGIN_URL}?changed=1`);
}
