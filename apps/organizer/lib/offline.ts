import type { Draft } from "./draft.ts";
import { type Way } from "./tax.ts";

export type Status = "unpaid" | "late" | "paid" | "cancelled";
export type Booking = { code: string; on: string; name: string; email: string; phone: string; at: string; way: Way; ticket: string; ticketName: string; count: number; people: number; total: number; due: string; status: Status; paidAt: string };

/** Income tax rules: nobody may take this much in cash from one person for one event. */
export const CASH_LIMIT = 200_000;

/** Offline bookings come from the booking system. The organizer builder no longer invents them. */
export function offlineBookings(_d: Draft, _now: string): Booking[] {
  return [];
}

export const owed = (list: Booking[], status: Status) => list.filter((x) => x.status === status).reduce((n, x) => n + x.total, 0);
