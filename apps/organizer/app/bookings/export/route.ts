import { pageOfBookings, type BookingPage } from "@tavaro/core/organizer";
import { formatWhen } from "@tavaro/ui/format";
import { answerColumns } from "@/lib/answers";
import { bookingsAsk } from "@/lib/bookings-page";
import { csvFile } from "@/lib/csv";
import { paidByText } from "@/lib/phone";
import { requireStaff } from "@/lib/session";

const PER = 500;

/** Every booking the list shows, over all of its pages. The file of one event has a column for each question. Over all events the answers share one, as each event asks its own. */
export async function GET(request: Request) {
  if ((await requireStaff()).blocked?.includes("export")) return new Response("An admin switched off downloads for you.", { status: 403 });
  const query = Object.fromEntries(new URL(request.url).searchParams);
  const { q, at, tab } = await bookingsAsk(query);
  const event = query.event || null;
  const status = tab === "all" || tab === "waiting" ? undefined : tab;
  const bookings: BookingPage["rows"] = [];
  for (let page = 0; ; page++) {
    const found = await pageOfBookings(event, { q, status, at: event ? at : "", page, per: PER });
    if (found.page < page) break; // past the end, the last page comes again
    bookings.push(...found.rows);
    if (found.rows.length < PER) break;
  }
  const { heads, cells } = event ? answerColumns(bookings) : { heads: ["Answers"], cells: (b: (typeof bookings)[number]) => [b.answers.map((a) => `${a.question}: ${a.value}`).join("; ")] };
  return csvFile(event ? `bookings-${event}` : "bookings", [
    ["Reference", "Status", "Event", "Name", "Email", "Phone", "Address", "City", "State", "PIN code", "Date", "Tickets", "People", "Arrived", "Total (INR)", status === "unfinished" ? "Started at" : "Paid at", "Paid by", "Razorpay payment", "Offers used", "Came in at", "Add-ons and donations", "Discount (INR)", "Payment fee (INR)", "GST (INR)", ...heads],
    ...bookings.map((b) => [b.code, b.status, b.event, b.name, b.email, b.phone, b.address, b.city, b.state, b.postal, formatWhen(b.startsAt.toISOString()), b.tickets, b.people, b.arrived, b.total / 100, formatWhen(b.paidAt.toISOString()), paidByText(b.paidBy), b.paymentId, b.offers.map((x) => x.name).join(", "), b.arrivals.map((x) => formatWhen(x.at)).join(", "),
      b.extras.map((x) => `${x.name} x ${x.count}`).join(", "), b.discount / 100, b.fee / 100, b.gst / 100, ...cells(b)]),
  ]);
}
