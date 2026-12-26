import { listEvents } from "@tavaro/core/organizer";
import { siteMenu, type Row } from "./events";
import { indiaAt } from "./tickets";

/** Every event in the booking system, as the pages list them. */
export const siteEvents = async (): Promise<Row[]> => (await listEvents()).map((e) => ({
  id: e.id, title: e.title, status: e.status, start: e.nextDate ? indiaAt(e.nextDate.getTime()) : "", past: !e.nextDate, liveAt: e.goesLiveAt ? indiaAt(e.goesLiveAt.getTime()) : "", by: e.organizer || undefined,
  sold: e.sold, capacity: e.capacity, revenue: e.revenue, refundsDue: e.refundsDue, href: `/events/${e.id}`, edit: e.status === "cancelled" ? undefined : `/events/build?event=${e.id}`, bookings: `/events/${e.id}/bookings`, sample: false, menu: siteMenu(e.id, e.status),
}));
