import type { Draft } from "../components/EventBuilder.tsx";
import { EMPTY } from "./draft.ts";
import { okEmail } from "./options.ts";
import { EMPTY_PUBLISHING, type Publishing } from "./publish.ts";
import { EMPTY_TAX, okGstin, type Tax } from "./tax.ts";

// FRONT END ONLY: kept in this browser until the backend stores them. Team accounts are already real and live in the staff table.
/** Someone who runs events. The second line is for the team only: never send it to the event page. */
export type Profile = {
  id: string; name: string; logo: string; bio: string; website: string; instagram: string; email: string;
  person: string; phone: string; mail: string; address: string; gstin: string; notes: string;
};
export type Refunds = Pick<Publishing, "refunds" | "refundDays" | "review">;
export type Settings = { org: { name: string; email: string; phone: string; address: string }; profiles: Profile[]; /** The profile new events start with. */ main: string; refunds: Refunds; coverFee: boolean; tax: Tax; /** Trial only: the server will know this from its Razorpay keys. */ razorpay: boolean; /** The "ready to sell" message was closed. */ readySeen: boolean };

export const newProfile = (): Profile => ({ id: "", name: "", logo: "", bio: "", website: "", instagram: "", email: "", person: "", phone: "", mail: "", address: "", gstin: "", notes: "" });
export const REFUNDS: Refunds = { refunds: EMPTY_PUBLISHING.refunds, refundDays: EMPTY_PUBLISHING.refundDays, review: EMPTY_PUBLISHING.review };
export const DEFAULTS: Settings = { org: { name: "Tavaro", email: "", phone: "", address: "" }, profiles: [{ ...newProfile(), id: "tavaro", name: "Tavaro" }], main: "tavaro", refunds: REFUNDS, coverFee: false, tax: EMPTY_TAX, razorpay: false, readySeen: false };

/* ---------- Checks ---------- */

/** Accepts "tavaro.in" and gives back a full address, or empty when it isn't one. */
export function tidySite(text: string): string {
  const v = text.trim();
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(v) ? v : `https://${v}`);
    return /^https?:$/.test(url.protocol) && /^[^.\s]+(\.[^.\s]+)+$/.test(url.hostname) && !url.username ? url.href.replace(/\/$/, "") : "";
  } catch { return ""; }
}
/** Takes a handle, an @handle or a link to the profile. */
export function tidyHandle(text: string): string {
  const v = text.trim().replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, "").replace(/^@/, "").replace(/[/?].*$/, "");
  return /^[a-z\d._]{1,30}$/i.test(v) ? v : "";
}
const okPhone = (v: string) => /^\+?[\d\s-]+$/.test(v.trim()) && /^\d{10,13}$/.test(v.replace(/\D/g, ""));
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
export function checkProfile(p: Profile, all: Profile[]): Partial<Record<keyof Profile, string>> {
  return {
    ...(p.name.trim().length < 2 ? { name: "Enter a name guests will know you by." } : all.some((x) => x.id !== p.id && same(x.name, p.name)) && { name: "Another organizer already has this name." }),
    ...(p.website.trim() && !tidySite(p.website) && { website: "Enter a web address, like tavaro.in." }),
    ...(p.instagram.trim() && !tidyHandle(p.instagram) && { instagram: "Enter a handle, like @tavaro." }),
    ...(p.email.trim() && !okEmail(p.email) && { email: "Enter a full email address, like name@example.com." }),
    ...(p.phone.trim() && !okPhone(p.phone) && { phone: "Enter a phone number with at least 10 digits." }),
    ...(p.mail.trim() && !okEmail(p.mail) && { mail: "Enter a full email address, like name@example.com." }),
    ...(p.gstin.trim() && !okGstin(p.gstin) && { gstin: "Check the GST number. It has 15 letters and digits." }),
  };
}
export const tidyProfile = (p: Profile): Profile => ({ ...p, name: p.name.trim().replace(/\s+/g, " "), bio: p.bio.trim(), website: p.website.trim() && tidySite(p.website), instagram: p.instagram.trim() && tidyHandle(p.instagram), email: p.email.trim(),
  person: p.person.trim(), phone: p.phone.trim(), mail: p.mail.trim(), address: p.address.trim(), gstin: p.gstin.replace(/\s/g, "").toUpperCase(), notes: p.notes.trim() });

export const checkOrg = (o: Settings["org"]) => ({
  ...(o.name.trim().length < 2 && { name: "Enter your business name." }),
  ...(o.email.trim() && !okEmail(o.email) && { email: "Enter a full email address, like name@example.com." }),
  ...(o.phone.trim() && !okPhone(o.phone) && { phone: "Enter a phone number with at least 10 digits." }),
});
export const checkRefunds = (r: Refunds) => (r.refunds === "yes" && !(/^\d{1,2}$/.test(r.refundDays) && Number(r.refundDays) >= 1 && Number(r.refundDays) <= 90) ? "Refund days must be from 1 to 90." : "");

/* ---------- Using them ---------- */

export const mainProfile = (s: Settings) => s.profiles.find((p) => p.id === s.main) ?? s.profiles[0];
/** An event keeps its organizer by name, so names are unique. */
export const profileOf = (s: Settings, name: string) => s.profiles.find((p) => same(p.name, name));
/** Whether they run an event, by the organizer saved on it. Events in the booking system don't have one yet, and those are Tavaro's own. */
export const runs = (p: Profile, by?: string) => (by ? same(by, p.name) : p.id === "tavaro");
export const saveProfile = (s: Settings, p: Profile): Settings => ({ ...s, profiles: s.profiles.some((x) => x.id === p.id) ? s.profiles.map((x) => (x.id === p.id ? p : x)) : [...s.profiles, p] });
/** The last one stays, because every event needs an organizer. */
export function removeProfile(s: Settings, id: string): Settings {
  const profiles = s.profiles.filter((p) => p.id !== id);
  return profiles.length ? { ...s, profiles, main: s.main === id ? profiles[0].id : s.main } : s;
}
/** A new event, with these settings already filled in. */
export const newDraft = (s: Settings, part: Partial<Draft> = {}): Draft => {
  const d = { ...EMPTY, ...part };
  return { ...d, pub: { ...d.pub, ...s.refunds, organizer: mainProfile(s).name }, options: { ...d.options, confirm: { ...d.options.confirm, replyTo: s.org.email }, tax: s.tax } };
};

const KEY = "tavaro-settings";
const draftTax = () => {
  try { return JSON.parse(localStorage.getItem("tavaro-event-draft") ?? "null")?.options?.tax; } catch { return undefined; }
};
export function loadSettings(): Settings {
  const x = JSON.parse(localStorage.getItem(KEY) ?? "{}");
  return { ...DEFAULTS, ...x, profiles: (x.profiles ?? DEFAULTS.profiles).map((p: Partial<Profile>) => ({ ...newProfile(), ...p })), org: { ...DEFAULTS.org, ...x.org }, refunds: { ...REFUNDS, ...x.refunds }, tax: { ...EMPTY_TAX, ...(x.tax ?? draftTax()) } };
}
export function saveSettings(s: Settings) {
  const before = JSON.stringify(loadSettings().tax);
  localStorage.setItem(KEY, JSON.stringify(s));
  try {
    const raw = localStorage.getItem("tavaro-event-draft");
    if (!raw) return;
    const d = JSON.parse(raw);
    if (d.pub?.kept && before === JSON.stringify(s.tax)) return; // opened from the booking system with its own GST, and GST wasn't what changed
    localStorage.setItem("tavaro-event-draft", JSON.stringify({ ...d, options: { ...(d.options ?? {}), tax: s.tax } }));
  } catch { /* the event stays as it was */ }
}
