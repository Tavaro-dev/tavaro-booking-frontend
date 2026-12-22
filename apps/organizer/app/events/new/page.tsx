import { EventForm } from "@/components/EventForm";
import styles from "@tavaro/ui/admin.module.css";
import { requireStaff } from "@/lib/session";

export default async function NewEventPage() {
  await requireStaff();
  return (
    <>
      <h1 className="display-3">New event</h1>
      <p className={styles.muted}>It starts as a draft. Next you&apos;ll add dates and tickets, then put it on sale.</p>
      <div className={styles.panel}><EventForm /></div>
    </>
  );
}
