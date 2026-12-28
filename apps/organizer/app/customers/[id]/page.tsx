import { notFound } from "next/navigation";
import { getAbout, getCustomer, getCustomerNote } from "@tavaro/core/organizer";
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
  const bookings = await getCustomer(id);
  if (!bookings?.length) notFound();
  const [person] = guestBook(guestsOf(bookings), now);
  const [note, about] = await Promise.all([getCustomerNote(person.id), getAbout(person.id)]);
  return <CustomerPage p={person} note={note} about={about} now={now} />;
}
