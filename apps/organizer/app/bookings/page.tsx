import Link from "next/link";
import { listBookings, listEvents } from "@tavaro/core/organizer";
import { formatInr } from "@tavaro/ui/format";
import admin from "@tavaro/ui/admin.module.css";
import tix from "@/components/tickets.module.css";
import site from "@/components/site.module.css";
import { requireStaff } from "@/lib/session";
import { indiaAt } from "@/lib/tickets";

export const metadata = { title: "Bookings | Tavaro Organizer" };

export default async function BookingsPage() {
  await requireStaff();
  const events = await listEvents();
  const groups = await Promise.all(events.map(async (event) => ({ event, bookings: await listBookings(event.id) })));
  const rows = groups.flatMap(({ event, bookings }) => bookings.map((booking) => ({ event, booking }))).sort((a, b) => b.booking.paidAt.getTime() - a.booking.paidAt.getTime());

  return (
    <>
      <div className={admin.head}><h1 className="display-3">Bookings</h1></div>
      {!rows.length ? (
        <section className={tix.blank}>
          <h2>No bookings yet</h2>
          <p>Each guest shows up here as soon as they book.</p>
        </section>
      ) : (
        <section className={site.page} aria-label="All bookings">
          <ul>
            {rows.map(({ event, booking }) => (
              <li key={booking.id}>
                <p><Link href={`/events/${event.id}/bookings`}>{event.title}</Link></p>
                <h3>{booking.name}</h3>
                <p>{booking.email} · {booking.phone}</p>
                <p>{booking.tickets} · {booking.code}</p>
                <p>{formatInr(booking.total)} · {indiaAt(booking.paidAt.getTime())}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
