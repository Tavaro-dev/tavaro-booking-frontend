import { listBookings, listEvents } from "@tavaro/core/organizer";
import { BookingsHome } from "@/components/BookingsHome";
import { guestsOf } from "@/lib/events";
import { requireStaff } from "@/lib/session";

export const metadata = { title: "Bookings | Tavaro Organizer" };

export default async function BookingsPage(props: PageProps<"/bookings">) {
  await requireStaff();
  const asked = (await props.searchParams).event;
  const id = Array.isArray(asked) ? asked[0] : asked;
  const events = (await listEvents()).filter((event) => event.status !== "draft").map(({ id, title, status }) => ({ id, title, status }));
  const event = events.find((row) => row.id === id);
  const list = event ? guestsOf(await listBookings(event.id)) : [];
  return <BookingsHome key={event?.id ?? ""} events={events} event={event} list={list} />;
}
