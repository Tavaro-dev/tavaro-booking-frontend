import { listBookings, listEvents } from "@tavaro/core/organizer";
import { BookingsHome } from "@/components/BookingsHome";
import { requireStaff } from "@/lib/session";
import { indiaAt } from "@/lib/tickets";

export const metadata = { title: "Bookings | Tavaro Organizer" };

export default async function BookingsPage(props: PageProps<"/bookings">) {
  await requireStaff();
  const asked = (await props.searchParams).event;
  const id = Array.isArray(asked) ? asked[0] : asked;
  const events = (await listEvents()).filter((event) => event.status !== "draft").map(({ id, title, status }) => ({ id, title, status }));
  const event = events.find((row) => row.id === id);
  const list = event ? (await listBookings(event.id)).map(({ startsAt, paidAt, ...row }) => ({ ...row, at: indiaAt(startsAt.getTime()), paid: indiaAt(paidAt.getTime()) })) : [];
  return <BookingsHome key={event?.id ?? ""} events={events} event={event} list={list} />;
}
