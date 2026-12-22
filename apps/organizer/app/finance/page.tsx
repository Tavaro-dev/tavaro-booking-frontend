import { Finance } from "@/components/Finance";
import { requireStaff } from "@/lib/session";

export const metadata = { title: "Finance | Tavaro Organizer" };

export default async function FinancePage() {
  const staff = await requireStaff();
  return <Finance isAdmin={staff.role === "admin"} />;
}
