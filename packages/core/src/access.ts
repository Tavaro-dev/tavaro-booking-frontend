/** Events kept behind a password. The pass is issued by booking-backend and stored in an httpOnly cookie. */
import { api, OrderError } from "./api.ts";

export async function openEvent(id: string, password: string): Promise<string | undefined> {
  try {
    const data = await api<{ pass: string }>(`/store/events/${encodeURIComponent(id)}/password`, {
      method: "POST",
      body: JSON.stringify({ password }),
    });
    return data.pass;
  } catch (error) {
    if (error instanceof OrderError) return undefined;
    throw error;
  }
}
