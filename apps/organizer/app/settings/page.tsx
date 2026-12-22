import { Settings } from "@/components/Settings";
import { requireStaff } from "@/lib/session";

export const metadata = { title: "Settings | Tavaro Organizer" };

export default async function SettingsPage() {
  await requireStaff("admin");
  return <Settings />;
}
