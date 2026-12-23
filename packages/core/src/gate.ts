/** Gate check-in through booking-backend. */
import { staffApi } from "./api.ts";
import { GUESTS_READY } from "./rules.ts";

export type GateSlot = { id: string; title: string; venue: string; startsAt: Date; today: boolean; arrived: number; sold: number; /** People on guest lists, and how many of them are in. */ listed: number; listArrived: number };

const asDate = (value: string | Date) => (value instanceof Date ? value : new Date(value));

export async function listGateSlots(id?: string): Promise<GateSlot[]> {
  const rows = id
    ? [await staffApi<GateSlot | null>(`/store/gate/slots/${id}`)].filter((row): row is GateSlot => !!row)
    : await staffApi<GateSlot[]>("/store/gate/slots");
  return rows.map((slot) => ({ ...slot, listed: slot.listed ?? 0, listArrived: slot.listArrived ?? 0, startsAt: asDate(slot.startsAt) }));
}

type Extra = { name: string; count: number };

export type CheckIn =
  | { outcome: "enter"; id: string; guest: string; ticket: string; position: number; of: number; section: string; extras: Extra[]; /** The booking's tickets not in yet. */ others: string[] }
  | { outcome: "used"; guest: string; ticket: string; at: string; secondsAgo: number; by: string }
  | { outcome: "wrong-date"; title: string; startsAt: string }
  | { outcome: "cancelled"; guest: string }
  | { outcome: "unknown" };

export const readCode = (text: string) => text.toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");

export async function checkIn(_staffId: string, slotId: string, scanned: string): Promise<CheckIn> {
  const r = await staffApi<CheckIn>(`/store/gate/slots/${encodeURIComponent(slotId)}/check-in`, {
    method: "POST",
    body: JSON.stringify({ code: scanned }),
  });
  if (r.outcome !== "enter") return r;
  // Without an id and the others, the scanner offers no Undo and no group entry.
  return { ...r, section: r.section ?? "", extras: r.extras ?? [], id: GUESTS_READY ? r.id : "", others: GUESTS_READY ? r.others : [] };
}

/** Lets people in by hand, or undoes it. Returns the tickets it changed: ones already so, cancelled or for another date stay as they are. */
export async function setArrived(slotId: string, tickets: string[], arrived: boolean): Promise<string[]> {
  return staffApi(`/store/gate/slots/${encodeURIComponent(slotId)}/arrivals`, { method: "PUT", body: JSON.stringify({ tickets, arrived }) });
}

export type GateGuest = {
  id: string; code: string; /** The guest list they are on, instead of a booking. */ list: string; name: string; extras: Extra[]; answers: { question: string; value: string }[];
  tickets: { id: string; name: string; section: string; position: number; at: string | null }[];
};

/** Paid bookings and guest lists for a date, by name. A POST, so names and phone numbers stay out of addresses and logs. */
export async function findGuests(slotId: string, search: string): Promise<{ guests: GateGuest[]; more: boolean }> {
  return staffApi(`/store/gate/slots/${encodeURIComponent(slotId)}/guests`, { method: "POST", body: JSON.stringify({ search }) });
}
