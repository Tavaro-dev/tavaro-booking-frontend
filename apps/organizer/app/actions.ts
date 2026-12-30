"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { changePassword, getStaff, signIn, signOut } from "@tavaro/core/auth";
import { BusyError, OrderError } from "@tavaro/core/orders";
import * as org from "@tavaro/core/organizer";
import type { ListChange } from "@tavaro/core/rules";
import type { Result } from "@tavaro/ui/ActionForm";
import { run } from "@/lib/run";
import { COOKIE, COOKIE_SCOPE, SCANNER_URL } from "@/lib/session";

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
  try {
    session = await signIn(text(form, "email"), text(form, "password"));
  } catch (e) {
    if (e instanceof BusyError) return { error: e.message };
    throw e;
  }
  if (!session) return { error: "That email and password don't match. After five wrong tries, wait 15 minutes." };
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
    redirect("/login");
  });
}

/** Publishes an event from the builder. `cover` is the photo the browser keeps, as a data address. */
export async function publishBuiltAction(input: unknown, cover: string): Promise<Result & { saved?: { id: string; tickets: string[] } }> {
  let saved: { id: string; tickets: string[] } | undefined;
  const result = await run(async (me) => {
    const [, data] = /^data:image\/[a-z]+;base64,(.+)$/.exec(String(cover)) ?? [];
    if (!data) throw new OrderError("Choose the cover photo again.");
    saved = await org.saveBuiltEvent(me.id, input, { bytes: new Uint8Array(Buffer.from(data, "base64")) });
    return "Published.";
  });
  return { ...result, saved };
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
  return run(async (me) => (await org.cancelBooking(me.id, id(form), form.get("money") === "none", String(form.get("reason") ?? "")), "Cancelled."));
}
export async function sendTicketsAction(_: Result, form: FormData) {
  return run(async (me) => (await org.sendTickets(me.id, id(form)), "Tickets sent."));
}
export async function markRefundedAction(_: Result, form: FormData) {
  return run(async (me) => (await org.markRefunded(me.id, id(form)), "Marked as refunded."));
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
