/** Events kept behind a password. The browser is given a pass made from the stored hash, so a new password ends every old pass. */
import { createHash } from "node:crypto";
import { matches } from "./auth.ts";
import { db } from "./db.ts";
import { SettingsSchema } from "./offer.ts";

export const passFor = (hash: string) => createHash("sha256").update(`event pass ${hash}`).digest("hex");

/** Returns the pass, or undefined for a wrong password. ponytail: tries aren't counted; scrypt makes each one slow. Count them if passwords ever guard more than a guest list. */
export async function openEvent(id: string, password: string): Promise<string | undefined> {
  const [e] = await db()<{ settings: unknown }[]>`select settings from events where id = ${id} and status = 'published'`;
  const hash = e && SettingsSchema.parse(e.settings).password;
  return hash && (await matches(password.trim(), hash)) ? passFor(hash) : undefined;
}
