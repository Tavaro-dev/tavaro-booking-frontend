import { listAllBookings } from "@tavaro/core/organizer";
import admin from "@tavaro/ui/admin.module.css";
import { CustomersList } from "@/components/CustomersList";
import tix from "@/components/tickets.module.css";
import { guestBook } from "@/lib/customers";
import { guestsOf } from "@/lib/events";
import { requireStaff } from "@/lib/session";
import { indiaNow } from "@/lib/tickets";

export const metadata = { title: "Customers | Tavaro Organizer" };

export default async function CustomersPage() {
  await requireStaff();
  const now = indiaNow();
  const all = guestBook(guestsOf(await listAllBookings()), now);
  if (all.length) return <CustomersList all={all} now={now} />;
  return (
    <>
      <div className={admin.head}><h1 className="display-3">Customers</h1></div>
      <section className={tix.blank}>
        <h2>No customers yet</h2>
        <p>People who book your events will show up here.</p>
      </section>
    </>
  );
}
