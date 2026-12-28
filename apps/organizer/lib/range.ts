import type { Report } from "@tavaro/core/organizer";

/** From one day to another, both included, as `YYYY-MM-DD` in India time. */
export type Range = { from: string; to: string };

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const real = (day: string) => DAY.test(day) && !Number.isNaN(Date.parse(day)) && new Date(day).toISOString().startsWith(day);
export const addDays = (day: string, n: number) => new Date(Date.parse(day) + n * 86_400_000).toISOString().slice(0, 10);
const START = "2020-01-01"; // before the first sale

/** The quick choices. India's financial year starts in April. */
export function presets(today: string): [string, Range][] {
  const year = Number(today.slice(0, 4)) - (today.slice(5) < "04-01" ? 1 : 0);
  const month = `${today.slice(0, 7)}-01`;
  const before = addDays(month, -1);
  return [
    ["Last 7 days", { from: addDays(today, -6), to: today }],
    ["Last 30 days", { from: addDays(today, -29), to: today }],
    ["This month", { from: month, to: today }],
    ["Last month", { from: `${before.slice(0, 7)}-01`, to: before }],
    ["This financial year", { from: `${year}-04-01`, to: today }],
    ["Last financial year", { from: `${year - 1}-04-01`, to: `${year}-03-31` }],
  ];
}

/** The days asked for in a web address. The last 30 when they make no sense. */
export function rangeOf(from: string, to: string, today: string): Range {
  if (!real(from) || !real(to)) return { from: addDays(today, -29), to: today };
  const [a, b] = from <= to ? [from, to] : [to, from];
  return { from: a < START ? START : a, to: b < START ? START : b };
}

export type Bar = Range & Pick<Report["totals"], "taken" | "people" | "bookings" | "refunded">;
/** Every day of the range, with the empty ones. Too many days become weeks, then months. */
export function barsOf(days: Report["days"], { from, to }: Range): Bar[] {
  const count = (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;
  const bars: Bar[] = [];
  for (let day = from; day <= to;) {
    const end = count <= 31 ? day : count <= 183 ? addDays(day, 6) : addDays(`${addDays(`${day.slice(0, 7)}-01`, 31).slice(0, 7)}-01`, -1);
    bars.push({ from: day, to: end < to ? end : to, taken: 0, people: 0, bookings: 0, refunded: 0 });
    day = addDays(end, 1);
  }
  for (const x of days) {
    const bar = bars.find((b) => x.day >= b.from && x.day <= b.to);
    if (bar) for (const k of ["taken", "people", "bookings", "refunded"] as const) bar[k] += x[k];
  }
  return bars;
}
