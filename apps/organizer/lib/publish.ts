import { dateProblem, lastStart, repeats, startOf } from "./dates.ts";
import { changeProblem, replyProblem, waitProblems } from "./options.ts";
import type { Draft } from "./draft.ts";
import { offlineProblems, taxProblems } from "./tax.ts";
import * as T from "./tickets.ts";

// Publishing sends the event to the booking system (lib/connect.ts). The draft is kept there too, for the whole team.
export type Publishing = {
  kind: string; category: string; tags: string[]; organizer: string; pin: boolean;
  access: "public" | "link" | "password"; password: string;
  when: "now" | "later"; at: string;
  refunds: "yes" | "no"; refundDays: string; review: "auto" | "manual";
  slug: string; sample: boolean; refunded: string[]; refundedAt: Record<string, string>; // the event dashboard: link ending, unused sample flag, and which refunds were marked
  liveAt: string; // when it goes on sale; empty while it is a draft
  site: string; siteTickets: Record<string, string>; sent: string; // its id in the booking system, its tickets' ids there, and what was last sent
  /** Set when it was opened from the booking system: what the builder has no box for. `cover` is the photo that `alt` describes. */
  /** The event in the booking system these changes began from, so nobody else's are written over. */
  version?: string;
  kept?: { length: string; alt: string; cover: string; password: boolean };
};
export const EMPTY_PUBLISHING: Publishing = {
  kind: "", category: "", tags: [], organizer: "Tavaro", pin: false, access: "public", password: "", when: "now", at: "",
  refunds: "yes", refundDays: "7", review: "manual", slug: "", sample: false, refunded: [], refundedAt: {}, liveAt: "", site: "", siteTickets: {}, sent: "",
};

export const MAX_TAGS = 10;
/** Adds what was typed, split at commas, without repeats and up to the limit. */
export function addTags(tags: string[], typed: string): string[] {
  const out = [...tags];
  for (const raw of typed.split(",")) {
    const tag = raw.replace(/^[\s#]+/, "").trim().replace(/\s+/g, " ").slice(0, 30);
    if (tag && out.length < MAX_TAGS && !out.some((t) => t.toLowerCase() === tag.toLowerCase())) out.push(tag);
  }
  return out;
}

export { startOf };
export const stateOf = (p: Publishing, now: string): "draft" | "scheduled" | "published" => (!p.liveAt ? "draft" : p.liveAt > now ? "scheduled" : "published");
/** The last moment a guest can ask for a refund. For an event that repeats, the next date's. */
export const refundBy = (d: Draft) => (startOf(d) && /^\d{1,3}$/.test(d.pub.refundDays) ? T.hoursBefore(startOf(d), Number(d.pub.refundDays) * 24) : "");
export const takesMoney = (d: Draft) => d.setup.tickets.some((t) => t.kind !== "free") || d.setup.donations.length > 0 || d.setup.addons.some((a) => Number(a.price) > 0);

/** The cheapest price a guest can see. */
export function fromPrice(d: Draft, now: string): string {
  const seen = d.setup.tickets.filter((t) => !t.hidden);
  if (!seen.length) return "No tickets";
  if (seen.some((t) => t.kind === "free")) return seen.some((t) => t.kind !== "free") ? "Free and paid tickets" : "Free";
  const paid = seen.filter((t) => t.kind === "paid").map((t) => T.shownPrice(t, d.setup, lastStart(d), now));
  const gifts = seen.filter((t) => t.kind === "donation").map((t) => Number(t.price || 0));
  if (gifts.includes(0)) return paid.length ? `Pay what you want, or from ${T.rupees(Math.min(...paid))}` : "Pay what you want";
  return `${seen.length > 1 || gifts.length ? "From " : ""}${T.rupees(Math.min(...paid, ...gifts))}`;
}

export const STEPS = ["page", "tickets", "publish", "dashboard", "form", "confirmation", "changes", "waitlist", "payments", "offline", "tax", "guests", "reports"] as const;
export type Step = (typeof STEPS)[number];
/** `at`: the part of the page it is about, which is also its id there. */
export type Blocker = { text: string; step: Step; at?: string };
/** What stops the event from going on sale, and where to fix it. The dates may have changed since the tickets were saved, so those are checked again. */
export function blockers(d: Draft, now: string): Blocker[] {
  const out: Blocker[] = [];
  const add = (step: Step, text: string | false, at?: string) => { if (text) out.push({ step, text, ...(at && { at }) }); };
  const start = startOf(d, now);
  const last = lastStart(d); // tickets are on sale until then
  const p = d.pub;
  add("page", !d.cover && "Add a cover photo.", "cover");
  add("page", !d.title.trim() && "Add a title.", "title");
  add("page", !d.summary.trim() && "Add a summary.", "summary");
  add("page", dateProblem(d, now), "when");
  add("page", d.where === "venue" && !d.place.trim() && "Add the venue.", "where");
  add("page", d.where === "online" && !/^https?:\/\/\S+\.\S+/.test(d.link.trim()) && "Add the link to join, starting with https://", "where");
  add("tickets", !d.setup.tickets.length && "Add at least one ticket.");
  for (const t of d.setup.tickets) { const [e] = T.checkTicket(t, d.setup, last); add("tickets", e && `${t.name}: ${e}`); }
  for (const a of d.setup.addons) { const [e] = T.checkAddon(a, last); add("tickets", e && `${a.name}: ${e}`); }
  for (const x of d.setup.donations) { const [e] = T.checkDonation(x, last); add("tickets", e && `${x.name}: ${e}`); }
  for (const x of d.setup.promos) { const [e] = T.checkPromo(x, d.setup, last); add("tickets", e && `${x.name}: ${e}`); }
  add("tickets", d.setup.tickets.length > 0 && d.setup.tickets.every((t) => t.hidden) && !d.setup.promos.some((x) => x.kind === "code" && x.reveal) && "Every ticket is hidden. Show one, or add a promo code that unlocks them.");
  add("confirmation", replyProblem(d.options) && "Fix the reply email address.");
  add("changes", changeProblem(d.options) && "Fix the hours for ticket changes.");
  add("waitlist", Object.keys(waitProblems(d.options, d.setup)).length > 0 && "Fix the waitlist settings.");
  add("offline", takesMoney(d) && Object.keys(offlineProblems(d.options.offline)).length > 0 && "Fix the offline payment settings.");
  add("tax", takesMoney(d) && Object.keys(taxProblems(d.options.tax)).length > 0 && "Fix your GST details.");
  add("publish", !p.kind && "Choose the type of event.", "find");
  add("publish", !p.category && "Choose a category.", "find");
  add("page", !p.organizer.trim() && "Add the organizer's name.", "organizer");
  add("publish", p.access === "password" && !(p.kept?.password && !p.password) && p.password.trim().length < 4 && "Set an event password of at least 4 characters.", "access");
  add("publish", !p.liveAt && p.when === "later" && (!p.at ? "Choose when to publish." : p.at <= now ? "The publish time has passed. Choose a later one." : !!start && p.at >= start && "Publish before the event starts."), "time");
  if (takesMoney(d) && p.refunds === "yes") add("publish", !/^\d{1,2}$/.test(p.refundDays) || Number(p.refundDays) < 1 || Number(p.refundDays) > 90 ? "Refund days must be from 1 to 90." : !repeats(d) && !!start && start > now && refundBy(d) <= now && "The last day for refunds has already passed. Use fewer days.", "refunds");
  return out;
}
