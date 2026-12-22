import { notFound } from "next/navigation";
import { getEventAdmin, listBookings } from "@tavaro/core/organizer";
import { formatInr } from "@tavaro/ui/format";
import { EventBookings } from "@/components/EventBookings";
import { EventFrame } from "@/components/EventFrame";
import b from "@/components/builder.module.css";
import ev from "@/components/event.module.css";
import { requireStaff } from "@/lib/session";
import { indiaAt } from "@/lib/tickets";

export default async function BookingsPage(props: PageProps<"/events/[id]/bookings">) {
  await requireStaff();
  const { id } = await props.params;
  const [event, bookings] = await Promise.all([getEventAdmin(id), listBookings(id)]);
  if (!event) notFound();
  const paid = bookings.filter((x) => x.status === "paid");
  const due = bookings.filter((x) => x.status === "refund_due");
  const add = (list: typeof bookings, of: (x: (typeof bookings)[number]) => number) => list.reduce((n, x) => n + of(x), 0);
  return (
    <EventFrame event={event} at="Bookings and attendees">
      <div className={b.topbar}><h1 className="display-3">Bookings and attendees</h1></div>
      {bookings.length > 0 && (
        <section className={ev.house} aria-label="Totals">
          <dl className={ev.sums}>
            <div><dt>People coming</dt><dd>{add(paid, (x) => x.people).toLocaleString("en-IN")}</dd><dd>From {paid.length} {paid.length === 1 ? "booking" : "bookings"}</dd></div>
            <div><dt>Paid</dt><dd>{formatInr(add(paid, (x) => x.total))}</dd><dd>Before Razorpay fees</dd></div>
            <div><dt>Refunds to send</dt><dd>{due.length ? formatInr(add(due, (x) => x.total)) : "None"}</dd><dd>{due.length ? `For ${due.length} cancelled ${due.length === 1 ? "booking" : "bookings"}` : "Nobody is waiting for money"}</dd></div>
          </dl>
        </section>
      )}
      <EventBookings download={`/events/${id}/bookings/export`} list={bookings.map(({ startsAt, paidAt, ...x }) => ({ ...x, at: indiaAt(startsAt.getTime()), paid: indiaAt(paidAt.getTime()) }))} />
    </EventFrame>
  );
}
