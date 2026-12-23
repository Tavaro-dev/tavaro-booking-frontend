import type { Draft } from "../components/EventBuilder.tsx";
import { type Way } from "./tax.ts";
import * as T from "./tickets.ts";

export type Status = "unpaid" | "late" | "paid" | "cancelled";
export type Booking = { code: string; on: string; name: string; email: string; phone: string; at: string; way: Way; ticket: string; ticketName: string; count: number; people: number; total: number; due: string; status: Status; paidAt: string };

/** Income tax rules: nobody may take this much in cash from one person for one event. */
export const CASH_LIMIT = 200_000;

/** Paying at the venue is due when the event starts. Anything else is due after the days the organizer set, and never later than the start. */
export function dueAt(way: Way, at: string, days: string, start: string): string {
  if (way === "venue") return start;
  const due = T.hoursBefore(at, -24 * (Number(days) || 1));
  return start && start < due ? start : due;
}
/** Only bookings paid ahead can run out of time. A guest at the door can still pay. */
export const statusOf = (way: Way, due: string, now: string, paid: boolean, cancelled: boolean): Status => (cancelled ? "cancelled" : paid ? "paid" : way !== "venue" && !!due && due <= now ? "late" : "unpaid");

/** Offline bookings come from the booking system. The organizer builder no longer invents them. */
export function offlineBookings(_d: Draft, _now: string): Booking[] {
  return [];
}

export const owed = (list: Booking[], status: Status) => list.filter((x) => x.status === status).reduce((n, x) => n + x.total, 0);
