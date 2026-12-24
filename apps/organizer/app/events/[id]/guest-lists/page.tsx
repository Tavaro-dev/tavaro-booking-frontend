import { notFound } from "next/navigation";
import { getEventAdmin, listGuestLists } from "@tavaro/core/organizer";
import { GUESTS_READY } from "@tavaro/core/rules";
import { EventFrame } from "@/components/EventFrame";
import { SiteGuestLists } from "@/components/GuestLists";
import { requireStaff } from "@/lib/session";

export default async function GuestListsPage(props: PageProps<"/events/[id]/guest-lists">) {
  await requireStaff();
  if (!GUESTS_READY) notFound();
  const { id } = await props.params;
  const [event, lists] = await Promise.all([getEventAdmin(id), listGuestLists(id)]);
  if (!event || event.status === "cancelled") notFound();
  return <EventFrame event={event} at="Guest lists"><SiteGuestLists event={id} lists={lists} dates={event.slots.length} slots={event.slots} tickets={event.ticketTypes} /></EventFrame>;
}
