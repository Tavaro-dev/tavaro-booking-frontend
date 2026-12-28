import { getReport, type Report } from "@tavaro/core/organizer";
import { csvFile } from "@/lib/csv";
import { rangeOf } from "@/lib/range";
import { requireStaff } from "@/lib/session";
import { indiaAt, indiaNow, showTime } from "@/lib/tickets";

const SUMS = ["Bookings", "People", "Arrived", "Paid (INR)", "Paid online (INR)", "Refunded (INR)", "Refunds to send (INR)", "Discounts (INR)", "Fees guests paid (INR)", "GST (INR)"];
const sums = (x: Report["totals"]) => [x.bookings, x.people, x.arrived, x.taken / 100, x.online / 100, x.refunded / 100, x.due / 100, x.discount / 100, x.fee / 100, x.gst / 100];
const FILES: Record<string, (r: Report) => (string | number)[][]> = {
  days: (r) => [["Day", ...SUMS], ...r.days.map((x) => [x.day, ...sums(x)])],
  events: (r) => [["Event", ...SUMS], ...r.events.map((x) => [x.title, ...sums(x)])],
  tickets: (r) => [["Ticket", "Event", "Sold", "Paid (INR)"], ...r.tickets.map((x) => [x.name, x.event, x.sold, x.taken / 100])],
  refunds: (r) => [["Booking", "Guest", "Event", "Amount (INR)", "Paid at", "Status"], ...r.refunds.map((x) => [x.code, x.name, x.event, x.total / 100, showTime(indiaAt(Date.parse(x.paidAt))), { refund_due: "To send", refunding: "On its way", refunded: "Refunded" }[x.state]])],
};

export async function GET(request: Request) {
  if ((await requireStaff()).blocked?.includes("export")) return new Response("An admin switched off downloads for you.", { status: 403 });
  const query = new URL(request.url).searchParams;
  const what = query.get("what") ?? "";
  if (!Object.hasOwn(FILES, what)) return new Response("Not found", { status: 404 });
  const range = rangeOf(query.get("from") ?? "", query.get("to") ?? "", indiaNow().slice(0, 10));
  return csvFile(`${what}-${range.from}-to-${range.to}`, FILES[what](await getReport(range)));
}
