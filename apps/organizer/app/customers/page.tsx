import admin from "@tavaro/ui/admin.module.css";
import tix from "@/components/tickets.module.css";
import { requireStaff } from "@/lib/session";

export const metadata = { title: "Customers | Tavaro Organizer" };

export default async function CustomersPage() {
  await requireStaff();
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
