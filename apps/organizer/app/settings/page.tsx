import { Settings } from "@/components/Settings";
import { TeamSettings } from "@/components/TeamSettings";
import { requireStaff } from "@/lib/session";
import { teamSettings } from "@/lib/team";

export const metadata = { title: "Settings | Tavaro Organizer" };

export default async function SettingsPage() {
  await requireStaff("admin");
  return <TeamSettings value={await teamSettings()}><Settings /></TeamSettings>;
}
