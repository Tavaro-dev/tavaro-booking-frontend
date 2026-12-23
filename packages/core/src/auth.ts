import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { db } from "./db.ts";
import { OrderError } from "./orders.ts";
import type { Role } from "./rules.ts";

const SESSION_DAYS = 7;
const MAX_FAILED = 5;
const LOCK_MINUTES = 15;
export const MIN_PASSWORD = 12;

export type Staff = { id: string; email: string; name: string; role: Role };

const derive = promisify(scrypt) as (password: string, salt: Buffer, length: number, options: object) => Promise<Buffer>;
const COST = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };

/** `min` is lowered only by the local seed. */
export async function hashPassword(password: string, min = MIN_PASSWORD): Promise<string> {
  if (password.length < min || password.length > 200) throw new OrderError(`Use a password of at least ${min} characters.`);
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${(await derive(password, salt, 32, COST)).toString("hex")}`;
}

export async function matches(password: string, stored: string): Promise<boolean> {
  const [salt, hash] = stored.split(":").map((h) => Buffer.from(h, "hex"));
  return timingSafeEqual(await derive(password.slice(0, 200), salt, 32, COST), hash);
}

const digest = (token: string) => createHash("sha256").update(token).digest("hex");
// Checked for an unknown email, so it takes as long as a known one and doesn't give away who works here.
const NOBODY = `${"00".repeat(16)}:${"00".repeat(32)}`;

/** Returns a session token, or undefined for a wrong email or password, or a locked or closed account. */
export async function signIn(email: string, password: string): Promise<{ token: string; expires: Date } | undefined> {
  const sql = db();
  const [staff] = await sql<{ id: string; hash: string; usable: boolean }[]>`
    select id, password_hash as hash, active and (locked_until is null or locked_until < now()) as usable
    from staff where email = ${email.trim().toLowerCase()}`;
  const ok = await matches(password, staff?.hash ?? NOBODY);
  if (!staff?.usable) return undefined;
  if (!ok) {
    await sql`update staff set
      failed_logins = case when failed_logins + 1 >= ${MAX_FAILED} then 0 else failed_logins + 1 end,
      locked_until = case when failed_logins + 1 >= ${MAX_FAILED} then now() + ${LOCK_MINUTES} * interval '1 minute' end
      where id = ${staff.id}`;
    return undefined;
  }
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await sql`update staff set failed_logins = 0, locked_until = null where id = ${staff.id}`;
  await sql`delete from sessions where expires_at < now()`;
  await sql`insert into sessions (token_hash, staff_id, expires_at) values (${digest(token)}, ${staff.id}, ${expires})`;
  return { token, expires };
}

export async function getStaff(token: string): Promise<Staff | undefined> {
  const [staff] = await db()<Staff[]>`
    select s.id, s.email, s.name, s.role from sessions x join staff s on s.id = x.staff_id
    where x.token_hash = ${digest(token)} and x.expires_at > now() and s.active`;
  return staff;
}

export async function signOut(token: string) {
  await db()`delete from sessions where token_hash = ${digest(token)}`;
}

/** Signs out everywhere else too: the old password may be why it is being changed. */
export async function changePassword(staffId: string, current: string, next: string) {
  const sql = db();
  const [staff] = await sql<{ hash: string }[]>`select password_hash as hash from staff where id = ${staffId}`;
  if (!staff || !(await matches(current, staff.hash))) throw new OrderError("Your current password isn't right.");
  const hash = await hashPassword(next);
  await sql.begin(async (tx) => {
    await tx`update staff set password_hash = ${hash} where id = ${staffId}`;
    await tx`delete from sessions where staff_id = ${staffId}`;
  });
}
