import type { BuiltEvent, FormSettings } from "@tavaro/core/offer";
import type { EventAdmin } from "@tavaro/core/organizer";
import { tidyGstin, waysOn } from "./tax.ts";
import type { Draft } from "./draft.ts";
import { addDays, datesOf, endAt, startAt } from "./dates.ts";
import { hasChoices, respondMinutes, waitMode, type Options } from "./options.ts";
import { blockers, takesMoney, type Blocker } from "./publish.ts";
import { newDraft, type Settings } from "./settings.ts";
import * as T from "./tickets.ts";

/** What goes from the builder to the booking system, and what the booking pages can't do yet. */
export const forSale = (d: Draft) => d.setup.tickets.filter((t) => t.channel !== "At the door only");
const time = (at: string) => T.showTime(`2000-01-01T${at}`).split(", ").at(-1)!;

/** "4 hours", "1 hour 30 minutes" or "3 days". Empty when no end was set. */
export function lasts(d: Draft): string {
  const day = datesOf(d)[0];
  if (!day || !d.endTime) return "";
  const [from, to] = [startAt(d, day), endAt(d, day)];
  if (d.type === "days") { let n = 1; while (addDays(day, n) <= to.slice(0, 10)) n++; return n === 1 ? "1 day" : `${n} days`; }
  const minutes = (Date.parse(`${to}Z`) - Date.parse(`${from}Z`)) / 60_000;
  const say = (n: number, unit: string) => n > 0 && `${n} ${unit}${n === 1 ? "" : "s"}`;
  return [say(Math.floor(minutes / 60), "hour"), say(minutes % 60, "minute")].filter(Boolean).join(" ");
}

/** The event pages show one text, so the facts added separately follow the overview. */
function about(d: Draft): string {
  return [
    d.overview.trim() || d.summary.trim(),
    d.age && `Age: ${d.age}`, d.door && `Doors open ${d.door} minutes before the start.`, d.parking && `Parking: ${d.parking}`,
    d.lineup.length > 0 && `Line-up: ${d.lineup.join(", ")}`,
    d.agenda.length > 0 && `Agenda: ${d.agenda.map((a) => `${time(a.time)} ${a.title}`).join(", ")}`,
    ...d.faqs.map((f) => `${f.q} ${f.a}`),
  ].filter(Boolean).join("\n\n");
}

const photoFor = (title: string) => `Photo for ${title.trim()}`;
const coverMark = (cover: string) => `${cover.length} ${cover.slice(-24)}`;
const paise = (rupees: string) => Math.round(Number(rupees || 0) * 100);
const span = (x: { from: string; to: string }) => ({ from: x.from, to: x.to });
const perBooking = (x: { min: string; max: string }) => ({ min: Number(x.min), max: Number(x.max) });

/** The order form as the booking system keeps it, and back. */
export const formOf = (form: Options["form"]): FormSettings => ({
  minutes: Number(form.minutes), formNote: form.note, each: form.who === "each", canEdit: form.canEdit,
  questions: form.questions.map((q) => ({ id: q.id, text: q.text, kind: q.kind, choices: hasChoices(q.kind) ? q.choices : [], required: q.required, when: q.when, to: q.all ? null : q.to })),
});
export const formFrom = (s: FormSettings): Options["form"] => ({
  minutes: String(s.minutes), note: s.formNote, who: s.each ? "each" : "buyer", canEdit: s.canEdit,
  questions: s.questions.map(({ to, ...q }) => ({ ...q, all: !to, to: to ?? [] })),
});

/** Left out while there is none, as it was before there were waitlists. */
function waitOf(d: Draft): Pick<BuiltEvent["settings"], "waitlist"> {
  const w = d.options.waitlist;
  const mode = waitMode(d.options, d.setup);
  return mode === "off" ? {} : { waitlist: {
    open: true, on: mode === "event" ? null : forSale(d).filter((t) => t.waitlist).map((t) => t.id), auto: w.release === "auto", minutes: respondMinutes(w),
    most: w.max.trim() ? Number(w.max) : null, each: Number(w.each), phone: w.phone, joined: w.joined.trim(), offered: w.released.trim(),
  } };
}

/** Everything but dates and tickets. Discounts, add-ons and questions point at tickets by the builder's ids, sent along as each ticket's key. */
function settingsOf(d: Draft): BuiltEvent["settings"] {
  const { setup: s, pub: p, options: { form, confirm, tax } } = d;
  return {
    access: p.access, password: p.access === "password" ? p.password : "", organizer: p.organizer, kind: p.kind, tags: p.tags, pin: p.pin,
    ...(takesMoney(d) && { refundDays: p.refunds === "yes" ? Number(p.refundDays) : null }),
    link: d.where === "online" ? d.link.trim() : "", showLeft: s.showLeft, button: s.button, endedNote: s.endedNote, gstin: tax.on ? tidyGstin(tax.gstin) : "", gstRate: tax.on ? Number(tax.rate) || 0 : 0, gstMode: tax.mode, gstExempt: tax.exempt,
    ...formOf(form),
    done: [confirm.page.trim(), confirm.email.trim()].filter(Boolean).join("\n\n"), // no emails yet, so the booking page says both
    addons: s.addons.filter((a) => !a.hidden).map((a) => ({ id: a.id, name: a.name, description: a.description, note: a.note, price: paise(a.price), quantity: Number(a.quantity), needs: a.needs, ...perBooking(a), ...span(a) })),
    donations: s.donations.map((x) => ({ id: x.id, name: x.name, description: x.description, amount: paise(x.amount), fixed: x.mode === "fixed", ...span(x) })),
    promos: s.promos.map((x) => ({
      id: x.id, kind: x.kind, name: x.name, unit: x.unit, off: x.kind === "bxgy" ? 0 : x.unit === "percent" ? Number(x.off || 0) : paise(x.off), minTickets: x.kind === "quantity" ? Number(x.minTickets) : 1,
      get: x.kind === "bxgy" ? Number(x.get) : 1, pay: x.kind === "bxgy" ? Number(x.pay) : 1, limit: x.limit.trim() ? Number(x.limit) : null, reveal: x.reveal, on: x.all ? null : x.to, from: x.from, to: x.until,
    })),
    ...waitOf(d),
  };
}

/** The event as the booking system keeps it. Only for one without `siteStops`. */
export function toSite(d: Draft): BuiltEvent {
  const { setup: s, pub: p, options: { tax, confirm } } = d;
  const held = s.tickets.reduce((n, t) => n + T.heldOf(s, t.id) * Number(t.admits), 0);
  return {
    id: p.site || null,
    ...(p.site && p.version && { version: p.version }),
    event: {
      title: d.title, category: p.category, description: d.summary, about: about(d), imageAlt: p.kept?.alt && p.kept.cover === coverMark(d.cover) ? p.kept.alt : photoFor(d.title), duration: lasts(d) || (p.kept?.length ?? ""),
      venue: d.where === "venue" ? d.place : d.where === "online" ? "Online" : "To be announced",
    },
    capacity: String(T.capacity(s) - held),
    startsAt: datesOf(d).map((day) => startAt(d, day)),
    liveAt: p.when === "later" ? p.at : "",
    settings: settingsOf(d),
    lists: listsOf(d),
    tickets: forSale(d).map((t) => {
      const section = s.sections.find((x) => x.id === t.section);
      return {
        id: p.siteTickets[t.id] ?? null,
        input: { name: t.name, description: t.description, admits: t.admits, quantity: String(Number(t.quantity) - T.heldOf(s, t.id)), price: t.kind === "free" ? "0" : String(Number(t.price || 0)) },
        rules: {
          key: t.id, donation: t.kind === "donation", hidden: t.hidden, fee: t.kind !== "free" && !t.coverFee, gst: tax.on && t.kind !== "free" && t.gst !== false, showEnd: t.showEnd, ...perBooking(t), ...span(t),
          section: section?.name ?? "", places: section ? Number(section.capacity) : null, note: confirm.perTicket ? (confirm.byTicket[t.id] ?? "") : "",
        },
      };
    }),
  };
}

/** Lists made while trying the event out. The booking system takes them the first time only. */
const listsOf = (d: Draft) => d.guests.lists.map((l) => ({ name: l.name, most: l.limit.trim() ? Number(l.limit) : null, guests: l.guests.map(({ name, email, plus }) => ({ name, email, plus })) }));

/** What guests were last sent, small enough to keep, so a later change can be noticed. */
export function markOf(d: Draft): string {
  const { event, capacity, startsAt, liveAt, settings, tickets } = toSite(d);
  return JSON.stringify([event, capacity, startsAt, liveAt, settings, tickets.map((t) => [t.input, t.rules]), d.cover.length, d.cover.slice(-24)]);
}

/** The dates still to come, as India time. Sending the event again leaves the ones that are over alone. */
const coming = (e: EventAdmin, now: string) => e.slots.map((s) => ({ at: T.indiaAt(s.startsAt.getTime()), places: s.capacity })).filter((s) => s.at > now);

/** The builder has one start time and one number of places for every date. An event with more than that can't be opened in it without changing it. */
export const oneShape = (e: EventAdmin, now: string) => new Set(coming(e, now).map((s) => `${s.at.slice(11)} ${s.places}`)).size <= 1;

/** The reverse of `lasts`, for a length it could have written. Empty when it couldn't. */
function endFrom(duration: string, day: string, startTime: string): Partial<Draft> {
  const days = Number(/^(\d+) days$/.exec(duration)?.[1] ?? 0);
  if (days > 1 && day) return { type: "days", endDate: addDays(day, days - 1) };
  const [, h = 0, m = 0] = /^(?:(\d+) hours?)? ?(?:(\d+) minutes?)?$/.exec(duration) ?? [];
  const minutes = Number(h) * 60 + Number(m);
  return minutes > 0 && minutes <= 1440 ? { endTime: new Date(Date.parse(`2000-01-01T${startTime}Z`) + minutes * 60_000).toISOString().slice(11, 16) } : {};
}

/** The other way round: an event from the booking system as a draft, so sending it again without a change changes nothing. Only for one with `oneShape`.
 *  ponytail: age, FAQs, line-up and agenda come back as text in the overview, the way guests see them. Split them again if the booking system ever stores them apart. */
export function fromSite(e: EventAdmin, account: Settings, cover: string, now: string): Draft {
  const s = e.settings;
  const base = newDraft(account);
  const next = coming(e, now);
  const days = (next.length ? next : e.slots.slice(-1).map((x) => ({ at: T.indiaAt(x.startsAt.getTime()), places: x.capacity }))).sort((x, y) => x.at.localeCompare(y.at));
  const places = days[0]?.places ?? 0;
  const seen = new Set<string>();
  const keyed = e.ticketTypes.map((t) => { const id = t.rules.key && !seen.has(t.rules.key) ? t.rules.key : t.id; seen.add(id); return { ...t, id, site: t.id }; });
  const rupees = (n: number) => (n ? String(n / 100) : "");
  const order = (x: { min: number; max: number }) => ({ min: String(x.min), max: String(x.max) });
  const tax = s.gstRate > 0;
  const w = s.waitlist;

  const setup: T.Setup = {
    ...base.setup, showLeft: s.showLeft, button: s.button, endedNote: s.endedNote,
    sections: [...new Map(keyed.filter((t) => t.rules.section).map((t) => [t.rules.section, { id: t.rules.section, name: t.rules.section, capacity: String(t.rules.places ?? places) }])).values()],
    tickets: keyed.map((t) => {
      const kind = t.rules.donation ? "donation" : t.price ? "paid" : "free";
      return {
        ...T.newTicket(kind), id: t.id, name: t.name, description: t.description, quantity: String(t.quantity ?? places), price: rupees(t.price), admits: String(t.admits), section: t.rules.section,
        coverFee: kind !== "free" && !t.rules.fee, gst: !tax || kind === "free" || t.rules.gst, waitlist: w.open && !!w.on?.includes(t.id), showEnd: t.rules.showEnd, hidden: t.rules.hidden, from: t.rules.from, to: t.rules.to, ...order(t.rules),
      };
    }),
    addons: s.addons.map((x) => ({ ...T.newAddon(), id: x.id, name: x.name, description: x.description, note: x.note, price: rupees(x.price), quantity: String(x.quantity), needs: x.needs, from: x.from, to: x.to, ...order(x) })),
    donations: s.donations.map((x) => ({ id: x.id, name: x.name, description: x.description, mode: x.fixed ? "fixed" : "suggested", amount: rupees(x.amount), from: x.from, to: x.to })),
    promos: s.promos.map((x) => ({
      ...T.newPromo(x.kind), id: x.id, name: x.name, unit: x.unit, off: x.unit === "amount" ? rupees(x.off) : x.off ? String(x.off) : "", ...(x.kind === "quantity" && { minTickets: String(x.minTickets) }), ...(x.kind === "bxgy" && { get: String(x.get), pay: String(x.pay) }),
      limit: x.limit ? String(x.limit) : "", reveal: x.reveal, all: !x.on, to: x.on ?? [], from: x.from, until: x.to,
    })),
  };
  if (places && places !== T.places(setup)) setup.capacity = String(places);

  const notes = keyed.filter((t) => t.rules.note).map((t) => [t.id, t.rules.note]);
  const live = e.status === "published";
  const goes = e.goesLiveAt ? T.indiaAt(e.goesLiveAt.getTime()) : "";
  const duration = e.duration ?? "";
  const startTime = days[0]?.at.slice(11) ?? base.startTime;
  const when = { type: "single" as Draft["type"], startDate: "", dates: [] as string[], startTime, endDate: "", endTime: "" };
  if (days.length > 1) Object.assign(when, { type: "recurring", dates: days.map((x) => x.at.slice(0, 10)) });
  else when.startDate = days[0]?.at.slice(0, 10) ?? "";
  const d: Draft = {
    ...base, ...when, setup, title: e.title, summary: e.description, cover, overview: e.about === e.description ? "" : e.about,
    where: e.venue === "Online" ? "online" : e.venue === "To be announced" ? "tba" : "venue", place: e.venue === "Online" || e.venue === "To be announced" ? "" : e.venue, link: s.link,
    options: {
      ...base.options, ...(w.open && { waitlist: { event: !w.on, release: w.auto ? "auto" : "manual", max: w.most ? String(w.most) : "", each: String(w.each), phone: w.phone, hours: String(Math.floor(w.minutes / 60)), minutes: String(w.minutes % 60), joined: w.joined, released: w.offered } }), form: formFrom(s), confirm: { ...base.options.confirm, page: s.done, email: "", perTicket: notes.length > 0, byTicket: Object.fromEntries(notes) },
      // The booking system has no name for the GST details, and never gets one.
      tax: tax ? { ...base.options.tax, on: true, gstin: s.gstin, rate: String(s.gstRate), mode: s.gstMode, exempt: s.gstExempt, name: base.options.tax.name || account.org.name } : { ...base.options.tax, on: false, mode: s.gstMode, exempt: s.gstExempt, gstin: "" },
    },
    pub: {
      ...base.pub, kind: s.kind, category: e.category, tags: s.tags, pin: s.pin, access: s.access, password: "", organizer: s.organizer || base.pub.organizer,
      ...(s.refundDays !== undefined && (s.refundDays === null ? { refunds: "no" } : { refunds: "yes", refundDays: String(s.refundDays) })),
      when: goes ? "later" : "now", at: goes, liveAt: live ? goes || now : "", site: e.id, version: e.version, siteTickets: Object.fromEntries(keyed.map((t) => [t.id, t.site])),
      kept: { length: "", alt: e.imageAlt === photoFor(e.title) ? "" : e.imageAlt, cover: coverMark(cover), password: !!s.password },
    },
  };
  const timed = { ...d, endTime: "22:00", ...endFrom(duration, d.startDate, startTime) };
  const out = duration && lasts(timed) === duration ? timed : { ...d, pub: { ...d.pub, kept: { ...d.pub.kept!, length: duration } } };
  return { ...out, pub: { ...out.pub, sent: markOf(out) } };
}

/** Whether guests get the same from both, leaving out the photo and dates that are over. */
export function sameOnSite(a: Draft, b: Draft): boolean {
  const text = (d: Draft) => {
    const { event, capacity, startsAt, liveAt, settings, tickets } = toSite(d);
    return JSON.stringify([{ ...event, imageAlt: "" }, capacity, startsAt.filter((at) => at > T.indiaNow()), liveAt, { ...settings, password: "" }, tickets.map((t) => [t.input, t.rules])], (_, v) => (typeof v === "string" ? v.trim() : v)); // it is stored trimmed
  };
  return text(a) === text(b);
}

/** Everything that stops it going on sale: what is missing, then what the booking pages would get wrong. */
export function siteStops(d: Draft, now: string): Blocker[] {
  const out = blockers(d, now);
  const add = (step: Blocker["step"], text: string | false, at?: string) => { if (text) out.push({ step, text, ...(at && { at }) }); };
  add("page", about(d).length > 5000 && "Shorten the overview. It and the details below it can be 5,000 characters in all.", "about");
  add("page", d.where === "venue" && d.place.trim().length > 120 && "Shorten the venue to 120 characters.", "where");
  add("tickets", d.setup.tickets.length > 0 && !forSale(d).length && "Add a ticket people can buy online.");
  return out;
}

/** What was set up here and guests won't get yet, so nobody finds out from a guest. */
export function notYet(d: Draft): string[] {
  const { setup: s, options: o } = d;
  return [
    takesMoney(d) && waysOn(o.offline).length > 0 && "Offline payments. Guests pay online",
    (o.changes.type || o.changes.date) && "Changing their own tickets",
    s.qr !== "now" && "QR codes sent later. They show as soon as a guest books",
  ].filter((x) => !!x) as string[];
}
