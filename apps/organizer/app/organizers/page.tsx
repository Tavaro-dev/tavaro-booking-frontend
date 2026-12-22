import { Organizers } from "@/components/Organizers";
import { requireStaff } from "@/lib/session";
import { siteEvents } from "@/lib/site-events";

export const metadata = { title: "Organizers | Tavaro Organizer" };

export default async function OrganizersPage() {
  await requireStaff();
  return <Organizers events={await siteEvents()} />;
}
