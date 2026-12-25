import type { BuiltEvent, FormSettings } from "@tavaro/core/offer";
import { tidyGstin, waysOn } from "./tax.ts";
import type { Draft } from "../components/EventBuilder.tsx";
import { addDays, datesOf, endAt, startAt } from "./dates.ts";
import { hasChoices, type Options } from "./options.ts";
import { blockers, takesMoney, type Blocker } from "./publish.ts";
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
  };
}

/** The event as the booking system keeps it. Only for one without `siteStops`. */
export function toSite(d: Draft): BuiltEvent {
  const { setup: s, pub: p, options: { tax, confirm } } = d;
  const held = s.tickets.reduce((n, t) => n + T.heldOf(s, t.id) * Number(t.admits), 0);
  return {
    id: p.site || null,
    event: {
      title: d.title, category: p.category, description: d.summary, about: about(d), imageAlt: `Photo for ${d.title.trim()}`, duration: lasts(d),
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
  const { setup: s, options: o, pub: p } = d;
  return [
    s.tickets.some((t) => t.waitlist) || o.waitlist.event ? "The waitlist" : "",
    takesMoney(d) && waysOn(o.offline).length > 0 && "Offline payments. Guests pay online",
    (o.changes.type || o.changes.date) && "Changing their own tickets",
    takesMoney(d) && p.refunds === "yes" && p.review === "auto" && "Automatic refunds. You send each one yourself",
    s.qr !== "now" && "QR codes sent later. They show as soon as a guest books",
    p.pin && p.access === "public" && "Showing it first on the Tavaro site. It is first on the booking pages",
  ].filter((x) => !!x) as string[];
}
