import { notFound } from "next/navigation";
import { getEventAdmin } from "@tavaro/core/organizer";
import { Bookings } from "@/components/Bookings";
import { EventFrame } from "@/components/EventFrame";
import { KeepFresh } from "@/components/KeepFresh";
import { PhoneBookings } from "@/components/PhoneBookings";
import { bookingsAsk, bookingsFor } from "@/lib/bookings-page";
import { shopOf } from "@/lib/phone";
import { requireStaff } from "@/lib/session";

export default async function BookingsPage(props: PageProps<"/events/[id]/bookings">) {
  await requireStaff();
  const { id } = await props.params;
  const [event, shown] = await Promise.all([getEventAdmin(id), bookingsFor(id, await bookingsAsk(await props.searchParams))]);
  if (!event) notFound();
  return (
    <EventFrame event={event} at="Bookings and attendees">
      <PhoneBookings shop={shopOf(event)} />
      <Bookings {...shown} event={id} />
      <KeepFresh />
    </EventFrame>
  );
}
