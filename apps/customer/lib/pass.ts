import { cookies } from "next/headers";

export const passName = (id: string) => `event_${id}`;

/** Whether this browser has given the event's password. `pass` is empty for an event without one. */
export async function hasPass(id: string, pass: string): Promise<boolean> {
  return !pass || (await cookies()).get(passName(id))?.value === pass;
}
