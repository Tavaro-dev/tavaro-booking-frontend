import { getSettings, listDrafts, listEvents } from "@tavaro/core/organizer";
import { openDraft } from "./draft";
import { ofDraft, siteMenu, type Row } from "./events";
import { indiaAt, indiaNow } from "./tickets";

/** Every event in the booking system, as the pages list them. */
export const siteEvents = async (): Promise<Row[]> => (await listEvents()).map((e) => ({
  id: e.id, title: e.title, status: e.status, start: e.nextDate ? indiaAt(e.nextDate.getTime()) : "", past: !e.nextDate, liveAt: e.goesLiveAt ? indiaAt(e.goesLiveAt.getTime()) : "", by: e.organizer || undefined,
  sold: e.sold, capacity: e.capacity, revenue: e.revenue, refundsDue: e.refundsDue, href: `/events/${e.id}`, edit: e.status === "cancelled" ? undefined : `/events/build?event=${e.id}`, bookings: `/events/${e.id}/bookings`, sample: false, menu: siteMenu(e),
}));

/** Every event the team is still writing, or tried out before the booking system was connected. */
export async function draftEvents(): Promise<Row[]> {
  const [drafts, stored] = await Promise.all([listDrafts(), getSettings()]);
  return drafts.map((x) => ofDraft(openDraft(x.data, (stored as { tax?: object } | null)?.tax), indiaNow(), x.id));
}
