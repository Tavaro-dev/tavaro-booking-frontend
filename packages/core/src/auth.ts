/** Staff sign-in through booking-backend. Session cookies stay on the Next.js apps. */
import { api, OrderError, staffApi, STAFF_COOKIE, STAFF_REFRESH_COOKIE } from "./api.ts";
import type { Role } from "./rules.ts";

export const MIN_PASSWORD = 12;
export type Staff = { id: string; email: string; name: string; role: Role };

type Login = {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
};

export async function signIn(email: string, password: string): Promise<{ token: string; refresh: string; expires: Date } | undefined> {
  try {
    const data = await api<Login>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    return {
      token: data.accessToken,
      refresh: data.refreshToken,
      expires: new Date(Date.now() + 7 * 86_400_000),
    };
  } catch (error) {
    if (error instanceof OrderError) return undefined;
    throw error;
  }
}

export async function getStaff(token: string): Promise<Staff | undefined> {
  if (!token) return undefined;
  try {
    return await api<Staff>("/store/me", { headers: { Authorization: `Bearer ${token}` } });
  } catch {
    try {
      return await staffApi<Staff>("/store/me");
    } catch {
      return undefined;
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
  await staffApi("/auth/change-password", {
    method: "POST",
    body: JSON.stringify({ currentPassword: current, newPassword: next }),
  });
}

export { STAFF_COOKIE, STAFF_REFRESH_COOKIE };
