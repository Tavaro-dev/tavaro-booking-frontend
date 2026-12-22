import { AllReports } from "@/components/AllReports";
import { requireStaff } from "@/lib/session";

export const metadata = { title: "Reports | Tavaro Organizer" };

export default async function ReportsPage() {
  await requireStaff();
  return <AllReports />;
}
