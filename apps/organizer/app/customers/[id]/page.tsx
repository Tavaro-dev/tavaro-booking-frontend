import { notFound } from "next/navigation";
import { CustomerPage } from "@/components/CustomerPage";
import { CUSTOMERS } from "@/lib/dummy";
import { requireStaff } from "@/lib/session";

export const metadata = { title: "Customer | Tavaro Organizer" };

export default async function Page(props: PageProps<"/customers/[id]">) {
  await requireStaff();
  const { id } = await props.params;
  const c = CUSTOMERS.find((x) => x.id === id);
  if (!c) notFound();
  return <CustomerPage c={c} />;
}
