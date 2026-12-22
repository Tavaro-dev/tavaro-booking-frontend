import { MAX_TICKETS } from "@tavaro/core/rules";
import type { Draft } from "../components/EventBuilder.tsx";
import { CUSTOMERS } from "./dummy.ts";
import { sampleOrders } from "./sales.ts";
import { EMPTY_OFFLINE, EMPTY_TAX, type Offline, type Tax } from "./tax.ts";
import { hoursBefore, type Setup } from "./tickets.ts";

// FRONT END ONLY: what guests are asked and told around a booking. Numbers stay as typed until the backend is connected.
export type QKind = "short" | "long" | "one" | "many" | "yesno" | "number" | "date" | "agree";
export type Question = { id: string; text: string; kind: QKind; choices: string[]; required: boolean; when: "before" | "after"; all: boolean; to: string[] };
export type Options = {
  form: { who: "buyer" | "each"; questions: Question[]; canEdit: boolean; minutes: string; note: string };
  confirm: { page: string; email: string; replyTo: string; perTicket: boolean; byTicket: Record<string, string> };
  tax: Tax;
  offline: Offline;
  changes: { type: boolean; date: boolean; hours: string; cheaper: "refund" | "keep"; blocked: string[] };
  /** `event` is one list for the whole event. Lists for single tickets are the tickets' own `waitlist` switch. */
  waitlist: { event: boolean; release: "auto" | "manual"; max: string; each: string; phone: boolean; hours: string; minutes: string; joined: string; released: string; offers: Record<string, string>; gone: string[] };
};
export const EMPTY_OPTIONS: Options = {
  form: { who: "buyer", questions: [], canEdit: true, minutes: "10", note: "" },
  confirm: { page: "", email: "", replyTo: "", perTicket: false, byTicket: {} },
  tax: EMPTY_TAX,
  offline: EMPTY_OFFLINE,
  changes: { type: false, date: false, hours: "24", cheaper: "refund", blocked: [] },
  waitlist: {
    event: false, release: "auto", max: "", each: "1", phone: false, hours: "3", minutes: "0",
    joined: "You're on the waitlist. If a spot opens up, we'll email you a link to claim it.", released: "Good news, a spot just opened up. Use the link below to claim your ticket.", offers: {}, gone: [],
  },
};

/* ---------- Questions ---------- */

export const KINDS: Record<QKind, string> = { short: "Short answer", long: "Long answer", one: "Pick one", many: "Pick any", yesno: "Yes or no", number: "Number", date: "Date", agree: "Tick to agree" };
export const hasChoices = (k: QKind) => k === "one" || k === "many";

/** The checkout needs these for every booking, so they can't be removed or asked twice. */
export const ALWAYS = ["Name", "Email", "Phone", "Billing address"];
const ALWAYS_WORDS = ["full name", "email", "phone", "mobile", "whatsapp", "billing address", "city", "state", "pin code"];

type Ready = { text: string; kind: QKind; words: string; choices?: string[]; popular?: boolean };
export const LIBRARY: Ready[] = [
  { text: "Food preference", kind: "one", choices: ["Vegetarian", "Non-vegetarian", "Jain", "Vegan"], words: "meal diet veg dinner lunch", popular: true },
  { text: "Any allergies we should know about?", kind: "short", words: "allergy food nuts medical", popular: true },
  { text: "How did you hear about us?", kind: "one", choices: ["Instagram", "A friend", "Google", "Tavaro website", "Something else"], words: "source marketing hear", popular: true },
  { text: "T-shirt size", kind: "one", choices: ["S", "M", "L", "XL", "XXL"], words: "tshirt clothes merchandise", popular: true },
  { text: "Do you need step-free access or other help?", kind: "short", words: "accessibility wheelchair disability support", popular: true },
  { text: "Will you need parking?", kind: "yesno", words: "car vehicle", popular: true },
  { text: "Vehicle number", kind: "short", words: "car parking" },
  { text: "Age group", kind: "one", choices: ["Under 18", "18 to 24", "25 to 34", "35 to 49", "50 and over"], words: "age born birthday" },
  { text: "Gender", kind: "one", choices: ["Woman", "Man", "Another", "Prefer not to say"], words: "sex" },
  { text: "Company", kind: "short", words: "work business organisation organization" },
  { text: "Job title", kind: "short", words: "work role designation" },
  { text: "GST number for your invoice", kind: "short", words: "gstin tax bill company" },
  { text: "Instagram handle", kind: "short", words: "social media" },
  { text: "Emergency contact name and number", kind: "short", words: "safety phone" },
  { text: "Are you celebrating something?", kind: "short", words: "birthday anniversary occasion" },
  { text: "What do you hope to get from this event?", kind: "long", words: "goal expectation feedback" },
  { text: "I agree to the event rules", kind: "agree", words: "terms waiver consent policy" },
  { text: "I'm happy to appear in event photos", kind: "yesno", words: "photo video consent" },
];

const id = () => Math.random().toString(36).slice(2);
/** After payment and optional, so a new question never slows down a booking unless the organizer wants it to. */
export const newQuestion = (text = "", from?: Ready): Question => ({ id: id(), text: from?.text ?? text, kind: from?.kind ?? "short", choices: from?.choices ?? [], required: false, when: "after", all: true, to: [] });

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** What to offer for a search: ready-made questions not used yet, and whether the checkout already asks it. */
export function find(q: string, used: Question[]) {
  const look = q.trim().toLowerCase();
  const left = LIBRARY.filter((r) => !used.some((u) => same(u.text, r.text)));
  if (!look) return { ready: left.filter((r) => r.popular), always: false };
  return { ready: left.filter((r) => `${r.text} ${r.words}`.toLowerCase().includes(look)), always: look.length > 2 && ALWAYS_WORDS.some((w) => w.includes(look) || look === `${w} number`) };
}

export function checkQuestion(q: Question, all: Question[]): string {
  if (!q.text.trim()) return "Write the question.";
  if (all.some((x) => x.id !== q.id && same(x.text, q.text))) return "You already ask this.";
  if (/\b(password|passcode|otp|cvv|atm pin|(credit|debit|bank) card|card number|bank account)\b/i.test(q.text)) return "Never ask guests for passwords, card or bank details.";
  if (hasChoices(q.kind) && q.choices.length < 2) return "Add at least two choices, one on each line.";
  if (hasChoices(q.kind) && new Set(q.choices.map((c) => c.toLowerCase())).size < q.choices.length) return "Two choices are the same.";
  if (!q.all && !q.to.length) return "Choose at least one ticket, or ask everyone.";
  return "";
}
/** One choice a line; blank lines are dropped. */
export const toChoices = (text: string) => text.split("\n").map((x) => x.trim()).filter(Boolean);

const SECONDS: Record<QKind, number> = { short: 12, long: 40, one: 6, many: 10, yesno: 4, number: 6, date: 8, agree: 4 };
/** Whole minutes to fill in the form for one ticket. The questions that are always asked take about a minute. */
export const minutesFor = (qs: Question[]) => Math.ceil((55 + qs.reduce((n, q) => n + SECONDS[q.kind], 0)) / 60);

/** Moves a question up or down among those asked at the same time. */
export function move(qs: Question[], qid: string, by: -1 | 1): Question[] {
  const i = qs.findIndex((q) => q.id === qid);
  let j = i + by;
  while (qs[j] && qs[j].when !== qs[i].when) j += by;
  if (!qs[i] || !qs[j]) return qs;
  const out = [...qs];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

/* ---------- Confirmation, changes and waitlist ---------- */

export const okEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
const whole = (v: string) => (/^\d{1,5}$/.test(v.trim()) ? Number(v) : NaN);
export const respondMinutes = (w: Options["waitlist"]) => whole(w.hours || "0") * 60 + whole(w.minutes || "0");
export const waitMode = (o: Options, s: Setup): "off" | "event" | "tickets" => (o.waitlist.event ? "event" : s.tickets.some((t) => t.waitlist) ? "tickets" : "off");

export const replyProblem = (o: Options) => (o.confirm.replyTo.trim() && !okEmail(o.confirm.replyTo) ? "Enter a full email address, like name@example.com." : "");
export const changeProblem = (o: Options) => ((o.changes.type || o.changes.date) && !(whole(o.changes.hours) >= 0) ? "Enter a number of hours, or 0 to allow changes until the start." : "");
export function waitProblems(o: Options, s: Setup): { max?: string; each?: string; time?: string } {
  if (waitMode(o, s) === "off") return {};
  const w = o.waitlist;
  const each = whole(w.each);
  const time = respondMinutes(w);
  return {
    ...(w.max.trim() && !(whole(w.max) > 0) && { max: "Enter 1 or more, or leave it empty for no limit." }),
    ...(!(each >= 1 && each <= MAX_TICKETS) && { each: `Enter 1 to ${MAX_TICKETS}.` }),
    ...(!(time >= 15 && time <= 7 * 24 * 60) && { time: "Give people between 15 minutes and 7 days." }),
  };
}

/* ---------- DUMMY DATA: answers and people waiting, until the backend is connected ---------- */

const pick = (code: string, n: number) => { let h = 7; for (const c of code) h = (h * 31 + c.charCodeAt(0)) % 1_000_003; return h % n; };
const sampleOf = (q: Question, key: string): string => {
  switch (q.kind) {
    case "one": return q.choices[pick(key, q.choices.length)];
    case "many": return q.choices.filter((_, i) => i === pick(key, q.choices.length) || pick(key + i, 4) === 0).join(", ");
    case "yesno": return pick(key, 3) ? "Yes" : "No";
    case "number": return String(1 + pick(key, 5));
    case "date": return "1 Jan 2000";
    case "agree": return "Agreed";
    default: return "Sample answer";
  }
};
export type Answer = { code: string; name: string; email: string; ticket: string; values: string[] };
/** One row for each booking, or for each person when every guest is asked. An empty value was skipped; null means the question isn't for that ticket. */
export function sampleAnswers(d: Draft, now: string): (Omit<Answer, "values"> & { values: (string | null)[] })[] {
  const { who, questions } = d.options.form;
  return sampleOrders(d, now, d.pub.refunded).filter((o) => !o.refunded).flatMap((o) => o.lines.flatMap((l) =>
    Array.from({ length: who === "each" ? l.count * l.admits : 1 }, (_, i) => ({
      code: o.code, name: i ? `Guest ${i + 1} of ${o.name}` : o.name, email: o.email, ticket: l.name,
      values: questions.map((q) => (!q.all && !q.to.includes(l.ticket) ? null : !q.required && pick(o.code + q.id + i, 5) === 0 ? "" : sampleOf(q, o.code + q.id + i))),
    }))));
}
/** How many gave each choice, most first. */
export function tally(q: Question, values: (string | null)[]): [string, number][] {
  const keys = q.kind === "yesno" ? ["Yes", "No"] : q.choices;
  const picked = values.map((v) => (v ? (q.kind === "many" ? v.split(", ") : [v]) : []));
  return keys.map((k): [string, number] => [k, picked.filter((p) => p.includes(k)).length]).sort((a, b) => b[1] - a[1]);
}

export type Waiting = { id: string; name: string; email: string; phone: string; ticket: string; count: number };
export function sampleWaiting(d: Draft): Waiting[] {
  const mode = waitMode(d.options, d.setup);
  const w = d.options.waitlist;
  const tickets = d.setup.tickets.filter((t) => !t.hidden && (mode === "event" || t.waitlist));
  if (mode === "off" || !tickets.length) return [];
  return CUSTOMERS.slice(2, 2 + Math.min(7, whole(w.max) || 7)).filter((c) => !w.gone.includes(c.id))
    .map((c, i) => ({ id: c.id, name: c.name, email: c.email, phone: c.phone, ticket: mode === "event" ? "Any ticket" : tickets[i % tickets.length].name, count: Math.min(whole(w.each) || 1, 1 + (i % 2)) }));
}
/** When an offer runs out. */
export const offerEnds = (at: string, w: Options["waitlist"]) => hoursBefore(at, -(respondMinutes(w) || 0) / 60);
