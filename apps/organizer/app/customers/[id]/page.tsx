import { notFound } from "next/navigation";
import { getCustomerNote, listAllBookings } from "@tavaro/core/organizer";
import { CustomerPage } from "@/components/CustomerPage";
import { guestBook } from "@/lib/customers";
import { guestsOf } from "@/lib/events";
import { requireStaff } from "@/lib/session";
import { indiaNow } from "@/lib/tickets";

export const metadata = { title: "Customer | Tavaro Organizer" };

export default async function Page(props: PageProps<"/customers/[id]">) {
  await requireStaff();
  const { id } = await props.params;
  const now = indiaNow();
  const person = guestBook(guestsOf(await listAllBookings()), now).find((p) => p.list.some((x) => x.id === id));
  if (!person) notFound();
  return <CustomerPage p={person} note={await getCustomerNote(person.id)} now={now} />;
}
