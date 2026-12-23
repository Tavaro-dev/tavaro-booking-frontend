/** Gate check-in through booking-backend. */
import { staffApi } from "./api.ts";

export type GateSlot = { id: string; title: string; venue: string; startsAt: Date; today: boolean; arrived: number; sold: number };

const asDate = (value: string | Date) => (value instanceof Date ? value : new Date(value));

export async function listGateSlots(id?: string): Promise<GateSlot[]> {
  const rows = id
    ? [await staffApi<GateSlot | null>(`/store/gate/slots/${id}`)].filter((row): row is GateSlot => !!row)
    : await staffApi<GateSlot[]>("/store/gate/slots");
  return rows.map((slot) => ({ ...slot, startsAt: asDate(slot.startsAt) }));
}

export type CheckIn =
  | { outcome: "enter"; guest: string; ticket: string; position: number; of: number }
  | { outcome: "used"; guest: string; ticket: string; at: string; secondsAgo: number; by: string }
  | { outcome: "wrong-date"; title: string; startsAt: string }
  | { outcome: "cancelled"; guest: string }
  | { outcome: "unknown" };

export const readCode = (text: string) => text.toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");

export async function checkIn(_staffId: string, slotId: string, scanned: string): Promise<CheckIn> {
  return staffApi(`/store/gate/slots/${slotId}/check-in`, {
    method: "POST",
    body: JSON.stringify({ code: scanned }),
  });
}
