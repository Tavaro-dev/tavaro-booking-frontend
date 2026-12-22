"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { changePassword, signIn, signOut } from "@tavaro/core/auth";
import { OrderError } from "@tavaro/core/orders";
import type { Result } from "@tavaro/ui/ActionForm";
import { COOKIE, requireStaff } from "@/lib/session";

const text = (form: FormData, name: string) => String(form.get(name) ?? "");

export async function signInAction(_: Result, form: FormData): Promise<Result> {
  const session = await signIn(text(form, "email"), text(form, "password"));
  if (!session) return { error: "That email and password don't match. After five wrong tries, wait 15 minutes." };
  (await cookies()).set(COOKIE, session.token, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", expires: session.expires,
  });
  redirect("/");
}

export async function signOutAction() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await signOut(token);
  jar.delete(COOKIE);
  redirect("/login");
}

export async function changePasswordAction(_: Result, form: FormData): Promise<Result> {
  const me = await requireStaff();
  if (text(form, "next") !== text(form, "again")) return { error: "The two new passwords don't match." };
  try {
    await changePassword(me.id, text(form, "current"), text(form, "next"));
  } catch (e) {
    if (e instanceof OrderError) return { error: e.message };
    throw e;
  }
  redirect("/login");
}
