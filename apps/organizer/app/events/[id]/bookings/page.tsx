import { notFound } from "next/navigation";
import { getEventAdmin, listBookings, listGuestLists } from "@tavaro/core/organizer";
import { formatInr } from "@tavaro/ui/format";
import { EventBookings } from "@/components/EventBookings";
import { EventFrame } from "@/components/EventFrame";
import { PhoneBookings } from "@/components/PhoneBookings";
import styles from "@/components/phone.module.css";
import { guestsOf } from "@/lib/events";
import { indiaAt } from "@/lib/tickets";
import { datesToCome, paidDirect, timeLeft } from "@/lib/phone";
import { requireStaff } from "@/lib/session";

export default async function BookingsPage(props: PageProps<"/events/[id]/bookings">) {
  await requireStaff();
  const { id } = await props.params;
  const [event, bookings, lists] = await Promise.all([getEventAdmin(id), listBookings(id, true), listGuestLists(id)]);
  if (!event) notFound();
  const paid = bookings.filter((x) => x.status === "paid");
  const direct = paid.filter((x) => paidDirect(x.paidBy));
  const slots = datesToCome(event);
  const due = bookings.filter((x) => x.status === "refund_due");
  const add = (list: typeof bookings, of: (x: (typeof bookings)[number]) => number) => list.reduce((n, x) => n + of(x), 0);
  const fee = add(paid, (x) => x.fee);
  const count = (n: number) => `${n.toLocaleString("en-IN")} ${n === 1 ? "booking" : "bookings"}`;
  const holds = lists.flatMap((l) => l.holds ?? []).flatMap((h) => ((h.status === "unpaid" || h.status === "late") && h.startsAt ? [{ ...h, at: indiaAt(Date.parse(h.startsAt)), left: h.payBy ? timeLeft(h.payBy) : null }] : []))
    .sort((x, y) => (x.payBy ?? "").localeCompare(y.payBy ?? ""));
  const unpaid = holds.filter((h) => h.status === "unpaid");
  const booked = [
    ...paid.map((x) => ({ key: x.id, name: x.name, tickets: x.tickets, phone: x.phone, email: x.email, paid: true, startsAt: x.startsAt.toISOString() })),
    ...unpaid.map((h) => ({ key: h.id, name: h.contactName, tickets: h.tickets || `${h.quantity} ${h.ticketName}`, phone: h.contactPhone, email: h.contactEmail, paid: false, startsAt: h.startsAt! })),
  ];
  return (
    <EventFrame event={event} at="Bookings and attendees">
      <PhoneBookings id={id} event={event.title} open={event.status !== "cancelled" && slots.length > 0 && event.ticketTypes.length > 0} slots={slots} tickets={event.ticketTypes} gst={event.settings} booked={booked}>
        {(bookings.length > 0 || unpaid.length > 0) && (
          <dl className={styles.totals} aria-label="Totals">
            <div><dt>People coming</dt><dd>{add(paid, (x) => x.people).toLocaleString("en-IN")}</dd><dd>From {count(paid.length)}</dd></div>
            <div><dt>Paid</dt><dd>{formatInr(add(paid, (x) => x.total))}</dd>{direct.length > 0 && <dd>{formatInr(add(direct, (x) => x.total))} of it to you directly</dd>}{fee > 0 ? <dd>Includes {formatInr(fee)} payment fee</dd> : !direct.length && <dd>Before fees</dd>}</div>
            <div data-none={unpaid.length ? undefined : ""}><dt>Waiting</dt><dd>{unpaid.length ? formatInr(unpaid.reduce((n, h) => n + h.total, 0)) : "None"}</dd><dd>{unpaid.length ? `From ${count(unpaid.length)}` : "Nobody owes you"}</dd></div>
            <div data-none={due.length ? undefined : ""}><dt>Refunds to send</dt><dd>{due.length ? formatInr(add(due, (x) => x.total)) : "None"}</dd><dd>{due.length ? `For ${count(due.length)}` : "Nobody is waiting"}</dd></div>
          </dl>
        )}
      </PhoneBookings>
      <EventBookings id={id} event={event.title} list={guestsOf(bookings)} holds={holds} />
    </EventFrame>
  );
}
