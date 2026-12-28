import { Organizers } from "@/components/Organizers";
import { requireStaff } from "@/lib/session";
import { TeamSettings } from "@/components/TeamSettings";
import { draftEvents, siteEvents } from "@/lib/site-events";
import { teamSettings } from "@/lib/team";

export const metadata = { title: "Organizers | Tavaro Organizer" };

export default async function OrganizersPage() {
  await requireStaff();
  const [events, drafts, settings] = await Promise.all([siteEvents(), draftEvents(), teamSettings()]);
  return <TeamSettings value={settings}><Organizers events={[...events, ...drafts]} /></TeamSettings>;
}
