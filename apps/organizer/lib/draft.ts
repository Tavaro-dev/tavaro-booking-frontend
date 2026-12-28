import { upgrade } from "./dates.ts";
import { EMPTY_GUESTS, type Guests } from "./guests.ts";
import { EMPTY_OPTIONS, type Options } from "./options.ts";
import { EMPTY_PUBLISHING, type Publishing } from "./publish.ts";
import { EMPTY_SETUP, newTicket, type Setup, type Ticket } from "./tickets.ts";

/** An event as it is written in the builder. Saved for the whole team while it is written; guests see it once it is published. */
export type Draft = {
  title: string; summary: string; cover: string; type: "single" | "days" | "recurring";
  startDate: string; startTime: string; endDate: string; endTime: string; /** For an event that repeats: the days it is on, soonest first. */ dates: string[];
  where: "venue" | "online" | "tba"; place: string; link: string;
  overview: string; age: string; door: string; parking: string;
  faqs: { q: string; a: string }[]; lineup: string[]; agenda: { time: string; title: string }[]; setup: Setup; pub: Publishing; options: Options; guests: Guests;
};

export const EMPTY: Draft = {
  title: "", summary: "", cover: "", type: "single", startDate: "", startTime: "18:00", endDate: "", endTime: "22:00", dates: [],
  where: "venue", place: "", link: "", overview: "", age: "", door: "", parking: "", faqs: [], lineup: [], agenda: [], setup: EMPTY_SETUP, pub: EMPTY_PUBLISHING, options: EMPTY_OPTIONS, guests: EMPTY_GUESTS,
};

/** A stored event as the builder uses it. Fields added since it was saved get their defaults. GST is set once for every event, so `tax` replaces its own, except on one opened from the booking system. */
export function openDraft(stored: unknown, tax?: object): Draft {
  const x = upgrade(stored as Partial<Draft>);
  const o = (x.options ?? {}) as Partial<Draft["options"]>;
  const options = {
    form: { ...EMPTY_OPTIONS.form, ...o.form }, confirm: { ...EMPTY_OPTIONS.confirm, ...o.confirm }, tax: { ...EMPTY_OPTIONS.tax, ...o.tax, ...(!x.pub?.kept && tax) },
    offline: { ...EMPTY_OPTIONS.offline, ...o.offline }, changes: { ...EMPTY_OPTIONS.changes, ...o.changes }, waitlist: { ...EMPTY_OPTIONS.waitlist, ...o.waitlist },
  };
  const tickets = ((x.setup?.tickets ?? []) as Ticket[]).map((t) => ({ ...newTicket(t.kind ?? "paid"), ...t, gst: t.gst !== false }));
  return { ...EMPTY, ...x, pub: { ...EMPTY.pub, ...x.pub }, options, guests: { ...EMPTY_GUESTS, ...x.guests }, setup: { ...EMPTY_SETUP, ...x.setup, tickets } };
}
