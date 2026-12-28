/** Pieces the pretend backend is made of. */
import { randomUUID } from "node:crypto";
import type { IncomingMessage } from "node:http";
import { SettingsSchema, type Settings } from "../packages/core/src/offer.ts";

export const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();
const rules = (key: string) => ({ key, from: "", to: "", donation: false, hidden: false, min: 1, max: 10, fee: false, gst: false, showEnd: false, section: "", places: null, note: "" });
export const event = (id: string, title: string, left: number, settings: object = {}) => ({
  id, title, description: "One night only.", about: "One night only.", category: "Music", venue: "Kokapet", duration: "2 hours", imageSrc: "/photos/none", imageAlt: title,
  slots: [{ id: randomUUID() as string, startsAt: day(20), left, sold: {}, extras: {}, kept: [] }, { id: randomUUID() as string, startsAt: day(21), left, sold: {}, extras: {}, kept: [] }],
  ticketTypes: [{ id: randomUUID() as string, name: "General", description: "", price: 50_000, admits: 1, quantity: 50, rules: rules("ga") }],
  settings: SettingsSchema.parse(settings) as Settings, codes: false, locked: false,
});

export type Row = { id: string; code: string; status: "paid" | "refund_due" | "refunded" | "cancelled" | "unfinished"; name: string; email: string; phone: string; total: number; people: number; arrived: number; startsAt: string; paidAt: string; tickets: string; paymentId: string; paidBy: string; extras: { name: string; price: number; count: number }[]; answers: { id: string; n: number; question: string; value: string }[]; offers?: { name: string; tickets: number }[]; arrivals?: { ticket: string; position: number; at: string; by: string }[]; bookUrl?: string; discount: number; fee: number; gst?: number; refundAsk?: { at: string; note: string } | null; event: string; eventId: string; address: string; city: string; state: string; postal: string };
export const sum = (list: Row[]) => ({ bookings: list.filter((b) => b.status === "paid").length, people: list.filter((b) => b.status === "paid").length, arrived: 0, taken: list.length * 50_000, online: list.length * 50_000, refunded: 0, due: list.filter((b) => b.status !== "paid").length * 50_000, fee: 0, gst: list.filter((b) => b.status === "paid").reduce((n, b) => n + (b.gst ?? 0), 0), discount: 0 });

export class Wrong extends Error {
  readonly status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}
export type Ask = { url: URL; body: Record<string, any>; headers: IncomingMessage["headers"]; id: string };
