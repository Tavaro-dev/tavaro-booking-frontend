/** Published events, promo codes and photos, read through booking-backend. */
import { cookies } from "next/headers";
import { api, apiRaw, OrderError } from "./api.ts";
import type { EventInfo, TicketType } from "./rules.ts";
import type { Promo } from "./offer.ts";

const eventPass = async (id: string) => (await cookies()).get(`event_${id}`)?.value ?? "";

export async function getEvents(id?: string): Promise<EventInfo[]> {
  try {
    if (id === undefined) return await api<EventInfo[]>("/store/events");
    const pass = await eventPass(id);
    const event = await api<EventInfo>(`/store/events/${encodeURIComponent(id)}`, {
      headers: pass ? { "x-event-pass": pass } : {},
    });
    return event ? [event] : [];
  } catch (error) {
    if (error instanceof OrderError) return [];
    throw error;
  }
}

export async function useCode(eventId: string, code: string): Promise<{ promo: Promo; ticketTypes: TicketType[] } | undefined> {
  try {
    const pass = await eventPass(eventId);
    const found = await api<{ promo: Promo; ticketTypes: TicketType[] } | null>(
      `/store/events/${encodeURIComponent(eventId)}/code`,
      { method: "POST", body: JSON.stringify({ code }), headers: pass ? { "x-event-pass": pass } : {} },
    );
    return found?.promo ? found : undefined;
  } catch (error) {
    if (error instanceof OrderError) return undefined;
    throw error;
  }
}

/** Puts a guest on the list for a sold-out ticket. Throws an OrderError with what is wrong. */
export async function joinWaitlist(eventId: string, input: { slotId: string; ticketTypeId: string; count: number; name: string; email: string; phone: string }) {
  const pass = await eventPass(eventId);
  await api(`/store/events/${encodeURIComponent(eventId)}/waitlist`, { method: "POST", body: JSON.stringify(input), headers: pass ? { "x-event-pass": pass } : {} });
}

export type PublicEvent = Pick<EventInfo, "id" | "title" | "description" | "category" | "venue" | "duration" | "imageSrc" | "imageAlt"> & {
  about: string;
  slots: string[];
  /** Every date still to come is full. */
  soldOut: boolean;
  ticketTypes: { id: string; name: string; description: string; price: number }[];
};

export async function getPublicEvents(): Promise<PublicEvent[]> {
  return api<PublicEvent[]>("/store/landing");
}

export async function getImage(id: string, staff = false): Promise<{ type: string; bytes: Uint8Array } | undefined> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return undefined;
  const res = staff
    ? await (await import("./api.ts")).staffRaw(`/store/manage/photos/${id}`)
    : await apiRaw(`/photos/${id}`);
  if (!res.ok) return undefined;
  return { type: res.headers.get("content-type") ?? "image/jpeg", bytes: new Uint8Array(await res.arrayBuffer()) };
}
