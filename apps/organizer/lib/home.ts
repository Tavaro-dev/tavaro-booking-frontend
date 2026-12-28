const ms = (day: string) => Date.parse(`${day.slice(0, 10)}T00:00:00Z`);
export const daysTo = (at: string, now: string) => Math.round((ms(at) - ms(now)) / 86_400_000);

/** The big figure on the ticket and the words under it. */
export function toGo(start: string, now: string): [string, string] {
  const d = daysTo(start, now);
  if (start <= now) return ["Now", "your event is on"];
  if (d === 0) return ["Today", "is the day"];
  return [d.toLocaleString("en-IN"), d === 1 ? "day to go" : "days to go"];
}

/** Tickets sold in the last 7 days and in the 7 before, from daily sales that end today. */
export const weeks = (daily: number[]) => {
  const sum = (a: number[]) => a.reduce((n, v) => n + v, 0);
  return { last: sum(daily.slice(-7)), before: sum(daily.slice(-14, -7)) };
};
