/** Organizer dashboard actions through booking-backend. */
import { staffApi } from "./api.ts";
import { BuiltEventSchema, FormSchema, TicketRulesSchema, type Settings } from "./offer.ts";
import { OrderError } from "./orders.ts";
import {
  EventInputSchema,
  GUESTS_READY,
  ListChangeSchema,
  SlotInputSchema,
  StaffInputSchema,
  BuiltTicketSchema,
  type Power,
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
  const { version } = input as { version?: string }; // as it was when the form was opened
  if (version) form.set("version", version);
  await staffApi(`/store/manage/events/${encodeURIComponent(id)}`, { method: "PATCH", body: form });
}

export async function saveBuiltEvent(_staffId: string, input: unknown, photo: Photo): Promise<{ id: string; tickets: string[]; version?: string }> {
  const { lists, ...event } = read(BuiltEventSchema, input);
  const built = GUESTS_READY ? { ...event, lists } : event;
  if (!photo) throw new OrderError("Choose the cover photo again.");
  const form = new FormData();
  form.set("payload", JSON.stringify(built));
  form.set("photo", new Blob([Uint8Array.from(photo.bytes)]), "photo");
  return staffApi("/store/manage/built", { method: "POST", body: form });
}

export async function saveForm(_staffId: string, id: string, input: unknown) {
  await staffApi(`/store/manage/events/${encodeURIComponent(id)}/form`, { method: "PATCH", body: JSON.stringify(read(FormSchema, input)) });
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

export async function sendTickets(_staffId: string, orderId: string) {
  await staffApi(`/store/manage/bookings/${orderId}/tickets`, { method: "POST" });
}

export async function markRefunded(_staffId: string, orderId: string) {
  await staffApi(`/store/manage/bookings/${orderId}/refunded`, { method: "POST" });
}

/** Sends the money back through Razorpay. PROCESSED when it has already gone. */
export const refundBooking = (orderId: string) => staffApi<{ status: string }>(`/store/manage/bookings/${orderId}/refund`, { method: "POST" });
/** They asked for their money back and don't get it. They are told, and their tickets still work. */
export const declineRefund = (orderId: string) => staffApi(`/store/manage/bookings/${orderId}/refund/decline`, { method: "POST" });
/** Sends a few of an event's refunds, and says how many are left. */
export const refundSome = (eventId: string) => staffApi<{ sent: number; failed: number; left: number }>(`/store/manage/events/${encodeURIComponent(eventId)}/refunds`, { method: "POST" });

export type EventSummary = {
  id: string;
  title: string;
  status: "draft" | "published" | "cancelled";
  /** It was on sale at some time, so it can have bookings even while it is a draft again. */
  everLive?: boolean;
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
  everLive?: boolean;
  category: string;
  venue: string;
  duration: string | null;
  description: string;
  about: string;
  imageId: string | null;
  imageAlt: string;
  goesLiveAt: Date | null;
  /** The password is only "set" or empty: what is stored for it stays on the server. */
  settings: Settings;
  /** Changes with every change to the event, its dates or its tickets. */
  version?: string;
  slots: { id: string; startsAt: Date; capacity: number; sold: number; arrived: number; held: number; revenue: number }[];
  ticketTypes: (TicketType & { sold: number; revenue: number; /** A booking has it, so it stays. */ used: boolean })[];
};

export async function getEventAdmin(id: string): Promise<EventAdmin | undefined> {
  try {
    const event = await staffApi<EventAdmin>(`/store/manage/events/${encodeURIComponent(id)}`);
    return {
      ...event,
      goesLiveAt: asDate(event.goesLiveAt),
      settings: { ...event.settings, password: event.settings.password ? "set" : "" },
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
  /** cancelled: a free booking called off, with nothing to refund. unfinished: they filled in their details and never paid. */
  status: "paid" | "refund_due" | "refunded" | "cancelled" | "unfinished";
  /** Refund due, and Razorpay is already sending it: nothing for the team to do. */
  refunding?: boolean;
  name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  postal: string;
  total: number;
  people: number;
  arrived: number;
  startsAt: Date;
  paidAt: Date;
  tickets: string;
  /** The email with their QR codes failed, so they may not have them. */
  ticketsUnsent?: boolean;
  paymentId: string;
  /** online, one of PAID_BY, offline when nobody recorded how, or empty for a free booking. */
  paidBy: string;
  extras: { name: string; price: number; count: number }[];
  answers: { id: string; n: number; question: string; value: string }[];
  /** The offers and codes they used, and on how many tickets. */
  offers: { name: string; tickets: number }[];
  /** Each ticket that came in: when, and who let it in. */
  arrivals: { ticket: string; position: number; at: string; by: string }[];
  /** Where an unfinished one can still be booked. */
  bookUrl?: string;
  discount: number;
  fee: number;
  /** The GST in the total. */
  gst: number;
  /** They asked for their money back, and nobody has answered yet. */
  refundAsk?: { at: string; note: string } | null;
};

const booking = <B extends Booking>(row: B): B => ({
  ...row,
  code: row.code ?? "",
  name: row.name ?? "",
  email: row.email ?? "",
  phone: row.phone ?? "",
  address: row.address ?? "",
  city: row.city ?? "",
  state: row.state ?? "",
  postal: row.postal ?? "",
  paidBy: row.paidBy ?? "",
  offers: row.offers ?? [],
  arrivals: row.arrivals ?? [],
  startsAt: asDate(row.startsAt)!,
  paidAt: asDate(row.paidAt) ?? new Date(0),
});

export async function listBookings(eventId: string, search = "", _limit = 100_000): Promise<Booking[]> {
  return (await staffApi<Booking[]>(
    `/store/manage/events/${encodeURIComponent(eventId)}/bookings${search ? `?q=${encodeURIComponent(search)}` : ""}`,
  )).map(booking);
}

/** What the team wrote about whoever made this booking. */
export const getCustomerNote = async (bookingId: string) => (await staffApi<{ note: string }>(`/store/manage/bookings/${encodeURIComponent(bookingId)}/customer-note`)).note;

export async function saveCustomerNote(_staffId: string, bookingId: string, note: string) {
  await staffApi(`/store/manage/bookings/${encodeURIComponent(bookingId)}/customer-note`, { method: "PUT", body: JSON.stringify({ note }) });
}

export const eraseCustomer = (bookingId: string) => staffApi(`/store/manage/customers/${encodeURIComponent(bookingId)}`, { method: "DELETE" });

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
    /** The part of the total that is only owed when they pay online. */
    fee?: number;
    total: number;
    payHours: number | null;
    payBy: string | null;
    paidAt: string | null;
    status: "unpaid" | "paid" | "late" | "cancelled" | null;
    payUrl: string;
    tickets: string;
    paidBy: string;
    /** The date their tickets are for. Null once the booking is gone. */
    startsAt: string | null;
  }[];
};

export async function listGuestLists(eventId: string): Promise<GuestList[]> {
  return staffApi(`/store/manage/events/${encodeURIComponent(eventId)}/guest-lists`);
}

export async function changeGuestLists(_staffId: string, eventId: string, input: unknown) {
  return staffApi<{ payUrl?: string } | void>(`/store/manage/events/${encodeURIComponent(eventId)}/guest-lists`, { method: "POST", body: JSON.stringify(read(ListChangeSchema, input)) });
}

/** What the team shares, as it was stored. Null until someone saves something. */
export const getSettings = async () => (await staffApi<{ data: unknown }>("/store/manage/settings")).data;

/** Changes only the parts that are sent. */
export async function changeSettings(part: object) {
  const form = new FormData();
  form.set("payload", JSON.stringify(part));
  return staffApi("/store/manage/settings", { method: "PATCH", body: form });
}

/** The events that are still being written, without their photos. */
export const listDrafts = () => staffApi<{ id: string; data: unknown; updatedAt: string; by: string }[]>("/store/manage/drafts");

export type SavedDraft = { id: string; version: number; data: unknown; cover: string };
/** One of them, or the changes to an event that were not sent yet. */
export async function getDraft(by: { id: string } | { event: string }): Promise<SavedDraft | null> {
  const path = "id" in by ? `/store/manage/drafts/${encodeURIComponent(by.id)}` : `/store/manage/events/${encodeURIComponent(by.event)}/draft`;
  return (await staffApi<{ draft: SavedDraft | null }>(path)).draft;
}

export async function saveDraft(x: { id?: string; version?: number; data: string; cover?: string }): Promise<{ id: string; version: number }> {
  const form = new FormData();
  form.set("data", x.data);
  if (x.version !== undefined) form.set("version", String(x.version));
  if (x.cover !== undefined) form.set("cover", x.cover);
  return staffApi(`/store/manage/drafts${x.id ? `/${encodeURIComponent(x.id)}` : ""}`, { method: x.id ? "PUT" : "POST", body: form });
}

export const deleteDraft = (id: string) => staffApi(`/store/manage/drafts/${encodeURIComponent(id)}`, { method: "DELETE" });

const asked = (x: object) => new URLSearchParams(Object.entries(x).flatMap(([k, v]) => (v === undefined || v === "" ? [] : [[k, String(v)]])));

export type BookingAsk = { q?: string; status?: Booking["status"] | "asked"; /** One date of the event, as the booking system writes it. */ at?: string; page?: number; per?: number; order?: "date" | "newest" };
export type BookingPage = {
  rows: (Booking & { event: string; eventId: string })[];
  /** How many match. */
  total: number;
  page: number;
  /** Over every booking, whatever was searched for. Money is in paise. `due` and `owed` leave out what Razorpay is already sending back. */
  sums: Record<Booking["status"], number> & { people: number; week: number; taken: number; direct: number; due: number; owed: number; /** Refund requests nobody has answered. */ asked: number };
  /** Each date of the event that has bookings. */
  dates: { at: string; people: number; arrived: number }[];
};
/** One page of an event's bookings, or of all of them. */
export async function pageOfBookings(eventId: string | null, ask: BookingAsk): Promise<BookingPage> {
  const page = await staffApi<BookingPage>(`/store/manage/${eventId ? `events/${encodeURIComponent(eventId)}/` : ""}bookings/page?${asked(ask)}`);
  return { ...page, rows: page.rows.map(booking) };
}

export type Unpaid = NonNullable<GuestList["holds"]>[number] & { event: string; eventId: string };
/** Everyone who still has to pay for tickets the team held, over every event. The first to run out leads. */
export const listUnpaid = () => staffApi<Unpaid[]>("/store/manage/bookings/unpaid");

export type CustomerAsk = { q?: string; group?: "" | "back" | "once" | "quiet" | "none"; sort?: "spent" | "last" | "often" | "name"; page?: number; per?: number } & /** `min` is in rupees, `from` and `to` are the days they booked. */ Partial<Record<"event" | "city" | "min" | "from" | "to" | "label" | "habit", string>>;
/** What a customer is like. came and missed: events where the door was used. deals: bookings with an offer or code. news: null when nobody asked them. */
export type About = { came: number; missed: number; deals: number; news: boolean | null; labels: string[] };
export type CustomerPage = { rows: BookingPage["rows"]; /** The bookings of each person, in the order they are shown. */ order: string[][]; found: Record<"back" | "once" | "quiet" | "none", number>; all: Record<"back" | "once" | "quiet" | "none", number>; spent: number; /** One for each person in `order`. */ about: About[]; choices: { events: { id: string; title: string }[]; cities: string[]; labels: string[] } };
export async function pageOfCustomers(ask: CustomerAsk): Promise<CustomerPage> {
  const page = await staffApi<CustomerPage>(`/store/manage/customers?${asked(ask)}`);
  return { ...page, rows: page.rows.map(booking) };
}

/** Also every label the team has used. */
export const getAbout = (bookingId: string) => staffApi<About & { known: string[] }>(`/store/manage/customers/${encodeURIComponent(bookingId)}/about`);
export const saveLabels = (bookingId: string, labels: string[]) => staffApi(`/store/manage/customers/${encodeURIComponent(bookingId)}/labels`, { method: "PUT", body: JSON.stringify({ labels }) });
export const stopNews = (bookingId: string) => staffApi(`/store/manage/customers/${encodeURIComponent(bookingId)}/news`, { method: "DELETE" });
/** `fresh`: how many of them had never booked before. */
export type CustomerInsights = {
  totals: { people: number; back: number; came: number; missed: number; news: number; asked: number };
  cities: { city: string; people: number; back: number; spent: number }[];
  events: { id: string; title: string; people: number; fresh: number; came: number; missed: number }[];
  months: { month: string; people: number; fresh: number }[];
  offers: { name: string; bookings: number; tickets: number }[];
};
export const getCustomerInsights = () => staffApi<CustomerInsights>("/store/manage/customers/insights");

/** Every booking of whoever made this one. Undefined when there is no such booking. */
export async function getCustomer(bookingId: string): Promise<BookingPage["rows"] | undefined> {
  try {
    return (await staffApi<BookingPage["rows"]>(`/store/manage/customers/${encodeURIComponent(bookingId)}`)).map(booking);
  } catch (error) {
    if (error instanceof OrderError && (error.status === 404 || error.status === 400)) return undefined;
    throw error;
  }
}

/** Money is in paise. `taken` is all that was paid, with what was or will be refunded still in it. */
export type ReportSums = { bookings: number; people: number; arrived: number; taken: number; online: number; refunded: number; due: number; fee: number; /** In bookings that stand. */ gst: number; discount: number };
export type Report = {
  totals: ReportSums;
  days: (ReportSums & { day: string })[];
  events: (ReportSums & { id: string; title: string })[];
  tickets: { event: string; name: string; sold: number; taken: number }[];
  ways: { way: string; bookings: number; taken: number }[];
  refunds: { code: string; name: string; event: string; eventId: string; total: number; paidAt: string; state: "refund_due" | "refunding" | "refunded" }[];
};
/** From one day to another, both included, in India time. */
export const getReport = (ask: { from: string; to: string }) => staffApi<Report>(`/store/manage/report?${asked(ask)}`);

export type Waiting = { id: string; name: string; email: string; phone: string; count: number; ticket: string; startsAt: string; joinedAt: string; state: "waiting" | "offered" | "booked" | "missed"; until: string | null };
export const listWaiting = (eventId: string) => staffApi<Waiting[]>(`/store/manage/events/${encodeURIComponent(eventId)}/waitlist`);
export const offerPlace = (id: string) => staffApi(`/store/manage/waitlist/${encodeURIComponent(id)}/offer`, { method: "POST" });
export const leaveWaitlist = (id: string) => staffApi(`/store/manage/waitlist/${encodeURIComponent(id)}`, { method: "DELETE" });

export type StaffRow = { id: string; name: string; email: string; role: Role; active: boolean; blocked?: Power[] };
export const setPowers = (id: string, blocked: Power[]) => staffApi(`/store/staff/${id}/powers`, { method: "PATCH", body: JSON.stringify({ blocked }) });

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

/** Gives a team member a new password and returns it. The old one stops working. */
export async function resetStaffPassword(id: string): Promise<string> {
  return (await staffApi<{ password: string }>(`/store/staff/${id}/password`, { method: "POST" })).password;
}

export async function setStaffActive(_byId: string, id: string, active: boolean) {
  await staffApi(`/store/staff/${id}`, { method: "PATCH", body: JSON.stringify({ active }) });
}
