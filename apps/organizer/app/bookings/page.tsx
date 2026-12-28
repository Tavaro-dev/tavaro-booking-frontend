import { getEventAdmin, listEvents } from "@tavaro/core/organizer";
import { BookingsHome } from "@/components/BookingsHome";
import { KeepFresh } from "@/components/KeepFresh";
import { bookingsAsk, bookingsFor } from "@/lib/bookings-page";
import { hasBookings } from "@/lib/events";
import { shopOf } from "@/lib/phone";
import { requireStaff } from "@/lib/session";

export const metadata = { title: "Bookings | Tavaro Organizer" };

export default async function BookingsPage(props: PageProps<"/bookings">) {
  await requireStaff();
  const query = await props.searchParams;
  const ask = await bookingsAsk(query);
  const events = (await listEvents()).filter(hasBookings).map((e) => ({ id: e.id, title: e.title, status: e.status, open: e.status === "published" && !!e.nextDate }));
  const id = events.find((e) => e.id === query.event)?.id ?? "";
  const [shown, event] = await Promise.all([bookingsFor(id || null, ask), id ? getEventAdmin(id) : undefined]);
  return <><BookingsHome key={id} events={events} id={id} shop={event && shopOf(event)} add={ask.add} {...shown} /><KeepFresh /></>;
}
