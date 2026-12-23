import admin from "@tavaro/ui/admin.module.css";
import tix from "@/components/tickets.module.css";
import { requireStaff } from "@/lib/session";

export const metadata = { title: "Reports | Tavaro Organizer" };

export default async function ReportsPage() {
  await requireStaff();
  return (
    <>
      <div className={admin.head}><h1 className="display-3">Reports</h1></div>
      <section className={tix.blank}>
        <h2>No reports yet</h2>
        <p>Sales and attendance reports appear after guests book.</p>
      </section>
    </>
  );
}
