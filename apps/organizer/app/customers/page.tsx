import { CustomersList } from "@/components/CustomersList";
import { requireStaff } from "@/lib/session";

export const metadata = { title: "Customers | Tavaro Organizer" };

export default async function CustomersPage() {
  await requireStaff();
  return <CustomersList />;
}
