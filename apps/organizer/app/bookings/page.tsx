import { listEvents } from "@tavaro/core/organizer";
import { AllBookings } from "@/components/AllBookings";
import { requireStaff } from "@/lib/session";

export const metadata = { title: "Bookings | Tavaro Organizer" };

export default async function BookingsPage() {
  await requireStaff();
  const events = await listEvents();
  return <AllBookings pages={Object.fromEntries(events.map((e) => [e.title, `/events/${e.id}`]))} />;
}
