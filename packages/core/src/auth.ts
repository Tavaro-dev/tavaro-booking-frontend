/** Staff sign-in through booking-backend. Session cookies stay on the Next.js apps. */
import { api, OrderError, staffApi, STAFF_COOKIE, STAFF_REFRESH_COOKIE } from "./api.ts";
import type { FeeRate } from "./offer.ts";
import type { Power, Role } from "./rules.ts";

export const MIN_PASSWORD = 12;
export type Staff = { id: string; email: string; name: string; role: Role; /** What an admin switched off for them. */ blocked?: Power[]; /** What Razorpay takes, as booking-backend charges it. */ fee?: FeeRate };
export type Session = { token: string; refresh: string; expires: Date };

type Login = {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
};

const sessionOf = (data: Login): Session => ({ token: data.accessToken, refresh: data.refreshToken, expires: new Date(Date.now() + 7 * 86_400_000) });

/** A `challenge` means the password was right, and the code from their email is still needed. Nothing when it was wrong. */
export async function signIn(email: string, password: string): Promise<Session | { challenge: string } | undefined> {
  try {
    const data = await api<Login | { codeNeeded: true; challenge: string }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    return "codeNeeded" in data ? { challenge: data.challenge } : sessionOf(data);
  } catch (error) {
    if (error instanceof OrderError) return undefined;
    throw error;
  }
}

/** The second step. Throws an OrderError with what is wrong with the code. */
export const signInWithCode = async (challenge: string, code: string) => sessionOf(await api<Login>("/auth/login/code", { method: "POST", body: JSON.stringify({ challenge, code }) }));

export async function getStaff(token: string): Promise<Staff | undefined> {
  if (!token) return undefined;
  try {
    return await api<Staff>("/store/me", { headers: { Authorization: `Bearer ${token}` } });
  } catch (error) {
    if (!(error instanceof OrderError)) throw error; // booking-backend is down or busy: not a reason to sign anyone out
    try {
      return await staffApi<Staff>("/store/me");
    } catch (again) {
      if (again instanceof OrderError) return undefined;
      throw again;
    }
  }
}

export async function signOut(token: string) {
  try {
    await api("/auth/logout", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({}),
    });
  } catch {
    // Signing out locally still proceeds.
  }
}

export async function changePassword(_staffId: string, current: string, next: string) {
  if (next.length < MIN_PASSWORD) throw new OrderError(`Use a password of at least ${MIN_PASSWORD} characters.`);
  if (next.replace(/\s/g, "").length < 8) throw new OrderError("Use letters, numbers or signs in your password, not only spaces.");
  await staffApi("/auth/change-password", {
    method: "POST",
    body: JSON.stringify({ currentPassword: current, newPassword: next }),
  });
}

export { STAFF_COOKIE, STAFF_REFRESH_COOKIE };
