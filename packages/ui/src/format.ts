/** Paise to rupees: 80000 → ₹800, 125050 → ₹1,250.50. */
export const formatInr = (paise: number) =>
  `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

// Always Hyderabad's time, wherever the guest or the server is. Put together from parts, because browsers and
// Node punctuate a whole formatted date differently, which breaks hydration.
const format = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Kolkata", weekday: "short", day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true,
});
const parts = (iso: string) => Object.fromEntries(format.formatToParts(new Date(iso)).map((p) => [p.type, p.value]));

/** "Sat, 13 Feb 2027" */
export function formatDate(iso: string) {
  const p = parts(iso);
  return `${p.weekday}, ${p.day} ${p.month} ${p.year}`;
}
/** "6:00 PM" */
export function formatTime(iso: string) {
  const p = parts(iso);
  return `${p.hour}:${p.minute} ${p.dayPeriod}`;
}
/** The day, or from the first to the last for an event over several, which the dashboard writes as "3 days". */
export function formatDays(iso: string, duration?: string | null) {
  const days = Number(/^(\d+) days$/.exec(duration ?? "")?.[1] ?? 0);
  return days > 1 ? `${formatDate(iso)} to ${formatDate(new Date(Date.parse(iso) + (days - 1) * 86_400_000).toISOString())}` : formatDate(iso);
}
export const formatWhen = (iso: string) => `${formatDate(iso)} · ${formatTime(iso)}`;
