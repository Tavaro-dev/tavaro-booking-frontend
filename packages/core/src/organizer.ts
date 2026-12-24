/** Organizer dashboard actions through booking-backend. */
import { staffApi } from "./api.ts";
import { BuiltEventSchema, TicketRulesSchema } from "./offer.ts";
import { OrderError } from "./orders.ts";
import {
  EventInputSchema,
  GUESTS_READY,
  ListChangeSchema,
  SlotInputSchema,
  StaffInputSchema,
  BuiltTicketSchema,
  type Role,
  type TicketType,
} from "./rules.ts";
import type { z } from "zod";

function read<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new OrderError(parsed.error.issues[0]?.message ?? "Please check the form.");
  return parsed.data;
}

export type Photo = { bytes: Uint8Array } | null;
export const MAX_PHOTO = 5 * 1024 * 1024;

const asDate = (value: string | Date | null | undefined) =>
  value ? (value instanceof Date ? value : new Date(value)) : null;

export async function createEvent(_staffId: string, input: unknown, photo: Photo): Promise<string> {
  const event = read(EventInputSchema, input);
  const form = new FormData();
  for (const [key, value] of Object.entries(event)) form.set(key, String(value ?? ""));
  if (photo) form.set("photo", new Blob([Uint8Array.from(photo.bytes)]), "photo");
  return staffApi("/store/manage/events", { method: "POST", body: form });
}

export async function updateEvent(_staffId: string, id: string, input: unknown, photo: Photo) {
  const event = read(EventInputSchema, input);
  const form = new FormData();
  for (const [key, value] of Object.entries(event)) form.set(key, String(value ?? ""));
  if (photo) form.set("photo", new Blob([Uint8Array.from(photo.bytes)]), "photo");
  await staffApi(`/store/manage/events/${encodeURIComponent(id)}`, { method: "PATCH", body: form });
}

export async function saveBuiltEvent(_staffId: string, input: unknown, photo: Photo): Promise<{ id: string; tickets: string[] }> {
  const { lists, ...event } = read(BuiltEventSchema, input);
  const built = GUESTS_READY ? { ...event, lists } : event;
  if (!photo) throw new OrderError("Choose the cover photo again.");
  const form = new FormData();
  form.set("payload", JSON.stringify(built));
  form.set("photo", new Blob([Uint8Array.from(photo.bytes)]), "photo");
  return staffApi("/store/manage/built", { method: "POST", body: form });
}

export async function publishEvent(_staffId: string, id: string) {
  await staffApi(`/store/manage/events/${encodeURIComponent(id)}/publish`, { method: "POST" });
}

export async function unpublishEvent(_staffId: string, id: string) {
  await staffApi(`/store/manage/events/${encodeURIComponent(id)}/unpublish`, { method: "POST" });
}

export async function cancelEvent(_staffId: string, id: string) {
  await staffApi(`/store/manage/events/${encodeURIComponent(id)}/cancel`, { method: "POST" });
}

export async function addSlot(_staffId: string, eventId: string, input: unknown) {
  const slot = read(SlotInputSchema, input);
  const startsAt =
    typeof input === "object" && input && "startsAt" in input
      ? String((input as { startsAt: unknown }).startsAt)
      : slot.startsAt.toISOString();
  await staffApi(`/store/manage/events/${encodeURIComponent(eventId)}/slots`, {
    method: "POST",
    body: JSON.stringify({ startsAt, capacity: slot.capacity }),
  });
}

export async function setCapacity(_staffId: string, slotId: string, input: unknown) {
  const { capacity } = read(SlotInputSchema.pick({ capacity: true }), input);
  await staffApi(`/store/manage/slots/${slotId}`, { method: "PATCH", body: JSON.stringify({ capacity }) });
}

export async function deleteSlot(_staffId: string, slotId: string) {
  await staffApi(`/store/manage/slots/${slotId}`, { method: "DELETE" });
}

const LiveTicketSchema = BuiltTicketSchema.extend({ rules: TicketRulesSchema.optional() });

export async function addTicketType(_staffId: string, eventId: string, input: unknown) {
  const type = read(LiveTicketSchema, input);
  await staffApi(`/store/manage/events/${encodeURIComponent(eventId)}/tickets`, {
    method: "POST",
    body: JSON.stringify(type),
  });
}

export async function updateTicketType(_staffId: string, id: string, input: unknown) {
  const type = read(LiveTicketSchema, input);
  await staffApi(`/store/manage/tickets/${id}`, { method: "PATCH", body: JSON.stringify(type) });
}

export async function deleteTicketType(_staffId: string, id: string) {
  await staffApi(`/store/manage/tickets/${id}`, { method: "DELETE" });
}

export async function cancelBooking(_staffId: string, orderId: string) {
  await staffApi(`/store/manage/bookings/${orderId}/cancel`, { method: "POST" });
}

export async function markRefunded(_staffId: string, orderId: string) {
  await staffApi(`/store/manage/bookings/${orderId}/refunded`, { method: "POST" });
}

export type EventSummary = {
  id: string;
  title: string;
  status: "draft" | "published" | "cancelled";
  nextDate: Date | null;
  goesLiveAt: Date | null;
  organizer: string;
  capacity: number;
  sold: number;
  revenue: number;
  refundsDue: number;
};

export async function listEvents(): Promise<EventSummary[]> {
  const rows = await staffApi<EventSummary[]>("/store/manage/events");
  return rows.map((row) => ({
    ...row,
    nextDate: asDate(row.nextDate),
    goesLiveAt: asDate(row.goesLiveAt),
  }));
}

export type EventAdmin = {
  id: string;
  title: string;
  status: EventSummary["status"];
  category: string;
  venue: string;
  duration: string | null;
  description: string;
  about: string;
  imageId: string | null;
  imageAlt: string;
  settings?: { gstRate: number; gstin: string; gstMode: "add" | "include"; gstExempt: boolean };
  slots: { id: string; startsAt: Date; capacity: number; sold: number; arrived: number; held: number; revenue: number }[];
  ticketTypes: (TicketType & { sold: number; revenue: number })[];
};

export async function getEventAdmin(id: string): Promise<EventAdmin | undefined> {
  try {
    const event = await staffApi<EventAdmin>(`/store/manage/events/${encodeURIComponent(id)}`);
    return {
      ...event,
      slots: event.slots.map((slot) => ({ ...slot, startsAt: asDate(slot.startsAt)! })),
    };
  } catch (error) {
    if (error instanceof OrderError) return undefined;
    throw error;
  }
}

export type Booking = {
  id: string;
  code: string;
  status: "paid" | "refund_due" | "refunded";
  name: string;
  email: string;
  phone: string;
  total: number;
  people: number;
  arrived: number;
  startsAt: Date;
  paidAt: Date;
  tickets: string;
  paymentId: string;
  extras: { name: string; price: number; count: number }[];
  answers: { n: number; question: string; value: string }[];
  discount: number;
  fee: number;
};

export async function listBookings(eventId: string, search = "", _limit = 100_000): Promise<Booking[]> {
  const rows = await staffApi<Booking[]>(
    `/store/manage/events/${encodeURIComponent(eventId)}/bookings${search ? `?q=${encodeURIComponent(search)}` : ""}`,
  );
  return rows.map((row) => ({
    ...row,
    code: row.code ?? "",
    name: row.name ?? "",
    email: row.email ?? "",
    phone: row.phone ?? "",
    startsAt: asDate(row.startsAt)!,
    paidAt: asDate(row.paidAt) ?? new Date(0),
  }));
}

export type GuestList = {
  id: string;
  name: string;
  most: number | null;
  kind?: "free" | "paid";
  contactName?: string;
  contactPhone?: string;
  contactEmail?: string;
  ticketName?: string;
  quantity?: number | null;
  unitPrice?: number | null;
  total?: number;
  payHours?: number | null;
  payBy?: string | null;
  paidAt?: string | null;
  status?: "unpaid" | "paid" | "late" | "cancelled" | null;
  payUrl?: string;
  startsAt?: string | null;
  guests: { id: string; name: string; email: string; plus: number; /** People let in, over every date. */ arrived: number }[];
  holds?: {
    id: string;
    contactName: string;
    contactPhone: string;
    contactEmail: string;
    ticketName: string;
    quantity: number | null;
    unitPrice: number | null;
    total: number;
    payHours: number | null;
    payBy: string | null;
    paidAt: string | null;
    status: "unpaid" | "paid" | "late" | "cancelled" | null;
    payUrl: string;
  }[];
};

export async function listGuestLists(eventId: string): Promise<GuestList[]> {
  return staffApi(`/store/manage/events/${encodeURIComponent(eventId)}/guest-lists`);
}

export async function changeGuestLists(_staffId: string, eventId: string, input: unknown) {
  return staffApi<{ payUrl?: string } | void>(`/store/manage/events/${encodeURIComponent(eventId)}/guest-lists`, { method: "POST", body: JSON.stringify(read(ListChangeSchema, input)) });
}

export type StaffRow = { id: string; name: string; email: string; role: Role; active: boolean };

export async function listStaff(): Promise<StaffRow[]> {
  return staffApi("/store/staff");
}

export async function addStaff(_byId: string | null, input: unknown): Promise<string> {
  const person = read(StaffInputSchema, input);
  const data = await staffApi<{ password: string }>("/store/staff", {
    method: "POST",
    body: JSON.stringify(person),
  });
  return data.password;
}

export async function setStaffActive(_byId: string, id: string, active: boolean) {
  await staffApi(`/store/staff/${id}`, { method: "PATCH", body: JSON.stringify({ active }) });
}
