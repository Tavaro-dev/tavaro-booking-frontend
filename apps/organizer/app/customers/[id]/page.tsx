import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/session";

export const metadata = { title: "Customer | Tavaro Organizer" };

export default async function Page(props: PageProps<"/customers/[id]">) {
  await requireStaff();
  await props.params;
  notFound();
}
