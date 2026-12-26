import type { Draft } from "../components/EventBuilder.tsx";
import { upgrade } from "./dates.ts";
import { EMPTY_GUESTS } from "./guests.ts";
import { EMPTY_OPTIONS } from "./options.ts";
import { EMPTY_PUBLISHING } from "./publish.ts";
import { EMPTY_SETUP, newTicket, type Ticket } from "./tickets.ts";

export const EMPTY: Draft = {
  title: "", summary: "", cover: "", type: "single", startDate: "", startTime: "18:00", endDate: "", endTime: "22:00", dates: [],
  where: "venue", place: "", link: "", overview: "", age: "", door: "", parking: "", faqs: [], lineup: [], agenda: [], setup: EMPTY_SETUP, pub: EMPTY_PUBLISHING, options: EMPTY_OPTIONS, guests: EMPTY_GUESTS,
};

export const KEY = "tavaro-event-draft";

/** The event kept in this browser. Fields added since it was saved get their defaults. */
const accountTax = () => {
  try {
    const tax = JSON.parse(localStorage.getItem("tavaro-settings") ?? "{}").tax;
    return tax && typeof tax === "object" ? tax : null;
  } catch { return null; }
};

export function loadDraft(): Draft | null {
  const saved = localStorage.getItem(KEY);
  if (!saved) return null;
  const x = upgrade(JSON.parse(saved));
  const o = x.options ?? {};
  const options = { form: { ...EMPTY_OPTIONS.form, ...o.form }, confirm: { ...EMPTY_OPTIONS.confirm, ...o.confirm }, tax: { ...EMPTY_OPTIONS.tax, ...o.tax, ...(x.pub?.kept ? {} : accountTax() ?? {}) }, offline: { ...EMPTY_OPTIONS.offline, ...o.offline }, changes: { ...EMPTY_OPTIONS.changes, ...o.changes }, waitlist: { ...EMPTY_OPTIONS.waitlist, ...o.waitlist } };
  const tickets = ((x.setup?.tickets ?? []) as Ticket[]).map((t) => ({ ...newTicket(t.kind ?? "paid"), ...t, gst: t.gst !== false }));
  return { ...EMPTY, ...x, pub: { ...EMPTY.pub, ...x.pub }, options, guests: { ...EMPTY_GUESTS, ...x.guests }, setup: { ...EMPTY_SETUP, ...x.setup, tickets } };
}
