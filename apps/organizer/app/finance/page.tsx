import admin from "@tavaro/ui/admin.module.css";
import tix from "@/components/tickets.module.css";
import { requireStaff } from "@/lib/session";

export const metadata = { title: "Finance | Tavaro Organizer" };

export default async function FinancePage() {
  await requireStaff();
  return (
    <>
      <div className={admin.head}><h1 className="display-3">Finance</h1></div>
      <section className={tix.blank}>
        <h2>No payouts yet</h2>
        <p>Money from paid bookings will show up here after the first sale.</p>
      </section>
    </>
  );
}
