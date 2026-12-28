"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { changePassword, getStaff, signIn, signInWithCode, signOut, type Session } from "@tavaro/core/auth";
import { BusyError, OrderError } from "@tavaro/core/orders";
import * as org from "@tavaro/core/organizer";
import { POWERS, type ListChange } from "@tavaro/core/rules";
import type { Result } from "@tavaro/ui/ActionForm";
import { openDraft } from "@/lib/draft";
import { moveOld } from "@/lib/old";
import { run } from "@/lib/run";
import { COOKIE, COOKIE_SCOPE, requireStaff, SCANNER_URL } from "@/lib/session";
import type { Change } from "@/lib/settings";

const text = (form: FormData, name: string) => String(form.get(name) ?? "");
const id = (form: FormData) => text(form, "id");

async function photo(form: FormData): Promise<org.Photo> {
  const file = form.get("photo");
  if (!(file instanceof File) || file.size === 0) return null;
  if (file.size > org.MAX_PHOTO) throw new OrderError("The photo must be smaller than 5 MB.");
  return { bytes: new Uint8Array(await file.arrayBuffer()) };
}

/** The one sign in for all staff. Door staff go to the scanner, everyone else to the dashboard. */
export async function signInAction(_: Result, form: FormData): Promise<Result> {
  let session: Awaited<ReturnType<typeof signIn>>;
  const jar = await cookies();
  try {
    session = await signIn(text(form, "email"), text(form, "password"));
  } catch (e) {
    if (e instanceof BusyError) return { error: e.message };
    console.error(e);
    return { error: "We couldn't sign you in just now. Please try again in a moment." };
  }
  if (!session) return { error: "That email and password don't match. After five wrong tries, wait 15 minutes." };
  if ("challenge" in session) {
    jar.set({ name: CODE, value: session.challenge, path: "/login", httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 600 });
    redirect("/login?code=1");
  }
  return enter(session);
}

const CODE = "tavaro_login_code"; // what the second step belongs to, for as long as the code works
/** The second step, when the booking system asks for the code from their email. */
export async function signInCodeAction(_: Result, form: FormData): Promise<Result> {
  const jar = await cookies();
  let session: Session;
  try {
    session = await signInWithCode(jar.get(CODE)?.value ?? "", text(form, "code"));
  } catch (e) {
    if (e instanceof BusyError || e instanceof OrderError) return { error: e.message };
    console.error(e);
    return { error: "We couldn't sign you in just now. Please try again in a moment." };
  }
  jar.delete({ name: CODE, path: "/login" });
  return enter(session);
}

async function enter(session: Session): Promise<never> {
  const jar = await cookies();
  jar.set({
    ...COOKIE_SCOPE, value: session.token, httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", expires: session.expires,
  });
  jar.set({
    name: "tavaro_staff_rt", path: COOKIE_SCOPE.path, domain: COOKIE_SCOPE.domain, value: session.refresh, httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", expires: session.expires,
  });
  const staff = await getStaff(session.token);
  redirect(staff?.role === "gate" ? SCANNER_URL : "/dashboard");
}

export async function signOutAction() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await signOut(token);
  jar.delete(COOKIE_SCOPE);
  jar.delete({ name: "tavaro_staff_rt", path: COOKIE_SCOPE.path, domain: COOKIE_SCOPE.domain });
  redirect("/login");
}

export async function changePasswordAction(_: Result, form: FormData): Promise<Result> {
  return run(async (me) => {
    if (text(form, "next") !== text(form, "again")) throw new OrderError("The two new passwords don't match.");
    await changePassword(me.id, text(form, "current"), text(form, "next"));
    redirect("/login?changed=1");
  });
}

export async function changeSettingsAction(part: Change): Promise<Result> {
  return run(async () => (await org.changeSettings(Object(part)), "Saved."));
}
export async function moveOldAction(settings: string, draft: string): Promise<Result> {
  return run(async (me) => (await moveOld(me.role === "admin", String(settings), String(draft)), "Moved."));
}

/** An unfinished event, or the unsent changes to one in the booking system. */
export async function openDraftAction(by: { id: string } | { event: string }) {
  await requireStaff();
  const [found, stored] = await Promise.all([org.getDraft(by), org.getSettings()]);
  return found && { id: found.id, version: found.version, draft: { ...openDraft(found.data, (stored as { tax?: object } | null)?.tax), cover: found.cover } };
}
/** Unlike the others, this neither redraws the page nor sends a signed-out person away: either would take what they are typing. */
export async function saveDraftAction(x: { id?: string; version?: number; data: string; cover?: string }): Promise<{ id: string; version: number } | { error: string; conflict: boolean }> {
  try {
    return await org.saveDraft(x);
  } catch (e) {
    if (e instanceof OrderError && e.message === "Please sign in.") return { error: "You're signed out. Sign in again in another tab, then come back here.", conflict: false };
    if (e instanceof OrderError || e instanceof BusyError) return { error: e.message, conflict: e instanceof OrderError && e.status === 409 };
    console.error(e);
    return { error: "Something went wrong on our side.", conflict: false };
  }
}
export async function deleteDraftAction(id: string): Promise<Result> {
  return run(async () => (await org.deleteDraft(String(id)), "Deleted."));
}

/** Publishes an event from the builder. `cover` is the photo the browser keeps, as a data address. */
export async function publishBuiltAction(input: unknown, cover: string): Promise<Result & { saved?: { id: string; tickets: string[]; version?: string }; /** Someone else changed it meanwhile, so nothing was sent. */ clash?: boolean }> {
  let saved: Awaited<ReturnType<typeof org.saveBuiltEvent>> | undefined;
  let clash = false;
  const result = await run(async (me) => {
    const [, data] = /^data:image\/[a-z]+;base64,(.+)$/.exec(String(cover)) ?? [];
    if (!data) throw new OrderError("Choose the cover photo again.");
    saved = await org.saveBuiltEvent(me.id, input, { bytes: new Uint8Array(Buffer.from(data, "base64")) }).catch((e) => {
      clash = e instanceof OrderError && e.message.startsWith("Someone else changed this event");
      throw e;
    });
    return "Published.";
  });
  return { ...result, saved, clash };
}

export async function takeOffSaleAction(eventId: string): Promise<Result> {
  return run(async (me) => {
    await org.unpublishEvent(me.id, String(eventId));
    return "Off sale.";
  });
}

export async function saveEventAction(_: Result, form: FormData): Promise<Result> {
  return run(async (me) => {
    const input = Object.fromEntries(form);
    if (id(form)) {
      await org.updateEvent(me.id, id(form), input, await photo(form));
      return "Saved.";
    }
    redirect(`/events/${await org.createEvent(me.id, input, await photo(form))}`);
  });
}

export async function publishAction(_: Result, form: FormData) {
  return run(async (me) => (await org.publishEvent(me.id, id(form)), "On sale."));
}
export async function unpublishAction(_: Result, form: FormData) {
  return run(async (me) => (await org.unpublishEvent(me.id, id(form)), "Off sale."));
}
export async function cancelEventAction(_: Result, form: FormData) {
  return run(async (me) => (await org.cancelEvent(me.id, id(form)), "Event cancelled."));
}

export async function addSlotAction(_: Result, form: FormData) {
  return run(async (me) => (await org.addSlot(me.id, id(form), Object.fromEntries(form)), "Date added."));
}
export async function setCapacityAction(_: Result, form: FormData) {
  return run(async (me) => (await org.setCapacity(me.id, id(form), Object.fromEntries(form)), "Saved."));
}
export async function deleteSlotAction(_: Result, form: FormData) {
  return run(async (me) => (await org.deleteSlot(me.id, id(form)), "Deleted."));
}

export async function addTicketTypeAction(_: Result, form: FormData) {
  return run(async (me) => (await org.addTicketType(me.id, id(form), Object.fromEntries(form)), "Ticket added."));
}
export async function updateTicketTypeAction(_: Result, form: FormData) {
  return run(async (me) => (await org.updateTicketType(me.id, id(form), Object.fromEntries(form)), "Saved."));
}
export async function saveLiveTicketAction(eventId: string, ticketId: string, input: unknown) {
  return run(async (me) => {
    if (ticketId) await org.updateTicketType(me.id, ticketId, input);
    else await org.addTicketType(me.id, String(eventId), input);
    return ticketId ? "Saved." : "Ticket added.";
  });
}
export async function saveFormAction(eventId: string, input: unknown): Promise<Result> {
  return run(async (me) => (await org.saveForm(me.id, String(eventId), input), "Updated."));
}
export async function saveCustomerNoteAction(_: Result, form: FormData) {
  return run(async (me) => (await org.saveCustomerNote(me.id, id(form), text(form, "note")), "Note saved."));
}
export async function deleteTicketTypeAction(_: Result, form: FormData) {
  return run(async (me) => (await org.deleteTicketType(me.id, id(form)), "Deleted."));
}

export async function guestListsAction(eventId: string, change: ListChange) {
  return run(async (me) => {
    const result = await org.changeGuestLists(me.id, String(eventId), change).catch((e) => {
      // Refused: the booking changed while the page was open, so show it as it is now.
      if (e instanceof OrderError && ["link", "collect", "cancel"].includes(change.do)) revalidatePath("/", "layout");
      throw e;
    });
    return result && typeof result === "object" && result.payUrl ? result.payUrl : "Saved.";
  });
}

export async function cancelBookingAction(_: Result, form: FormData) {
  return run(async (me) => (await org.cancelBooking(me.id, id(form)), "Cancelled."));
}
export async function sendTicketsAction(_: Result, form: FormData) {
  return run(async (me) => (await org.sendTickets(me.id, id(form)), "Tickets sent."));
}
export async function markRefundedAction(_: Result, form: FormData) {
  return run(async (me) => (await org.markRefunded(me.id, id(form)), "Marked as refunded."));
}

export async function refundBookingAction(_: Result, form: FormData) {
  return run(async () => ((await org.refundBooking(id(form))).status === "PROCESSED" ? "Refunded." : "Refund on its way."));
}
export async function declineRefundAction(_: Result, form: FormData) {
  return run(async () => (await org.declineRefund(id(form)), "Declined."));
}
/** Keeps going while some went out, for as long as a page may wait. */
export async function refundEventAction(_: Result, form: FormData) {
  return run(async () => {
    const until = Date.now() + 40_000;
    let sent = 0, now;
    do { now = await org.refundSome(id(form)); sent += now.sent; } while (now.left > 0 && now.sent > 0 && !now.failed && Date.now() < until);
    if (!sent && !now.failed && !now.left) return "Nothing to send. Guests who paid you directly are refunded by you.";
    const say = `${sent} ${sent === 1 ? "refund" : "refunds"} sent.`;
    if (now.failed) throw new OrderError(`${say} Razorpay didn't take ${now.failed}. Check the balance of your Razorpay account and try again in a minute.`);
    return now.left ? `${say} ${now.left} still to send. Press it again.` : say;
  });
}
export async function eraseCustomerAction(_: Result, form: FormData) {
  return run(async () => { await org.eraseCustomer(id(form)); redirect("/customers"); }, "admin");
}
export async function saveLabelsAction(_: Result, form: FormData) {
  const typed = [...form.getAll("label").map(String), ...text(form, "new").split(",")].map((x) => x.trim()).filter(Boolean);
  if (typed.some((x) => x.length > 30)) return { error: "Keep each label to 30 letters." };
  if (typed.length > 10) return { error: "A customer can have up to 10 labels." };
  return run(async () => (await org.saveLabels(id(form), typed), "Labels saved."));
}
export async function stopNewsAction(_: Result, form: FormData) {
  return run(async () => (await org.stopNews(id(form)), "They won't be on the list for news and offers any more."));
}
export async function setPowersAction(_: Result, form: FormData) {
  return run(async () => (await org.setPowers(id(form), POWERS.filter((p) => !form.has(p))), "Saved."), "admin");
}

export async function offerPlaceAction(_: Result, form: FormData) {
  return run(async () => (await org.offerPlace(id(form)), "Offered. They have an email with a payment link."));
}
export async function leaveWaitlistAction(_: Result, form: FormData) {
  return run(async () => (await org.leaveWaitlist(id(form)), "Removed."));
}

export async function addStaffAction(_: Result, form: FormData) {
  return run(async (me) => {
    const password = await org.addStaff(me.id, Object.fromEntries(form));
    return `Added. Their first password is ${password} — copy it now, it won't be shown again. Ask them to change it.`;
  }, "admin");
}
export async function resetStaffPasswordAction(_: Result, form: FormData) {
  return run(async () => `New password: ${await org.resetStaffPassword(id(form))} — copy it now, it won't be shown again. Ask them to change it.`, "admin");
}
export async function setStaffActiveAction(_: Result, form: FormData) {
  return run(async (me) => (await org.setStaffActive(me.id, id(form), text(form, "active") === "yes"), "Saved."), "admin");
}
