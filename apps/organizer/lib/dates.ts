import type { Draft } from "../components/EventBuilder.tsx";
import { capacity, indiaNow, showTime } from "./tickets.ts";

// When the event is on. "single": one day. "days": several days in a row on one ticket. "recurring": guests book one of `dates`, and each has its own places.
// ponytail: every date has the same times. The booking system can hold a time for each, so split them once someone needs two shows in a day.
export const MAX_DATES = 100;
type When = Pick<Draft, "type" | "startDate" | "startTime" | "endDate" | "endTime" | "dates">;

export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** Monday is 0. */
export const weekday = (day: string) => (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
/** "Sat 13 Feb 2027", or another shape. */
export const dayName = (day: string, o?: Intl.DateTimeFormatOptions) => {
  const text = new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", ...(o ?? { weekday: "short", day: "numeric", month: "short", year: "numeric" }) });
  return o ? text : text.replaceAll(",", "");
};
export const repeats = (d: Pick<Draft, "type">) => d.type === "recurring";

/** Every chosen weekday from one day to another, both included. Stops at the limit. */
export function everyWeek(from: string, until: string, days: number[], limit = MAX_DATES): string[] {
  const out: string[] = [];
  if (!from || !until || !days.length) return out;
  for (let day = from; day <= until && out.length < limit; day = addDays(day, 1)) if (days.includes(weekday(day))) out.push(day);
  return out;
}
export const withDates = (dates: string[], more: string[]) => [...new Set([...dates, ...more])].sort().slice(0, MAX_DATES);

/** The days it starts on, soonest first. */
export const datesOf = (d: When): string[] => (repeats(d) ? d.dates : d.startDate ? [d.startDate] : []);
export const startAt = (d: When, day: string) => `${day}T${d.startTime || "00:00"}`;
/** An end time before the start time means the next morning. */
export function endAt(d: When, day: string): string {
  const end = d.endTime || "23:59";
  if (d.type === "days") return `${d.endDate || day}T${end}`;
  return `${end <= d.startTime ? addDays(day, 1) : day}T${end}`;
}
export const comingDates = (d: When, now: string) => datesOf(d).filter((x) => endAt(d, x) > now);
/** When it starts. For an event that repeats: the next date that isn't over, or the last one. */
export const startOf = (d: When, now = indiaNow()) => { const day = comingDates(d, now)[0] ?? datesOf(d).at(-1); return day ? startAt(d, day) : ""; };
/** The last date's start, which is when ticket sales end unless a ticket says otherwise. */
export const lastStart = (d: When) => { const day = datesOf(d).at(-1); return day ? startAt(d, day) : ""; };
export const endOf = (d: When) => { const day = datesOf(d).at(-1); return day ? endAt(d, day) : ""; };

/** Places over every date. */
export const allPlaces = (d: When & Pick<Draft, "setup">) => capacity(d.setup) * Math.max(1, datesOf(d).length);

/** One short line, wherever the event is named. */
export function whenText(d: When, now = indiaNow()): string {
  const start = startOf(d, now);
  if (!start) return "Date not set";
  if (d.type === "days" && d.endDate > d.startDate) return `${showTime(start)} to ${dayName(d.endDate, { day: "numeric", month: "short", year: "numeric" })}`;
  const n = datesOf(d).length;
  return n > 1 ? `${n} dates, ${start > now ? "next" : "now on"} ${showTime(start)}` : showTime(start);
}

/** What stops the dates from being used, or "". */
export function dateProblem(d: When, now: string): string {
  if (repeats(d)) return !d.dates.length ? "Add at least one date." : endOf(d) <= now ? "Every date has passed. Add a new one." : "";
  if (!d.startDate) return "Set the date.";
  if (startOf(d, now) <= now) return "The event date has passed. Choose a new one.";
  return d.type === "days" ? (!d.endDate ? "Choose the last day." : d.endDate <= d.startDate ? "The last day must be after the first day." : "") : "";
}

/** Events saved when there were only two choices, and nothing to fill in for the second. */
export function upgrade<X extends Partial<When>>(x: X): X & { dates: string[] } {
  const long = !!x.endDate && !!x.startDate && x.endDate > x.startDate;
  if (x.dates) return { ...x, dates: x.dates };
  return { ...x, type: long ? "days" : x.type ?? "single", dates: x.type === "recurring" && !long && x.startDate ? [x.startDate] : [] };
}
