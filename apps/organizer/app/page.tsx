import Link from "next/link";
import { listEvents } from "@tavaro/core/organizer";
import { formatInr, formatWhen } from "@tavaro/ui/format";
import styles from "@tavaro/ui/admin.module.css";
import { Stats, Status } from "@/components/bits";
import { requireStaff } from "@/lib/session";

export default async function EventsPage() {
  await requireStaff();
  const events = await listEvents();
  const sum = (of: (e: (typeof events)[number]) => number) => events.reduce((n, e) => n + of(e), 0);
  return (
    <>
      <div className={styles.head}>
        <h1 className="display-3">Events</h1>
        <Link href="/events/new" className="btn solid sm">New Event</Link>
      </div>
      <Stats items={[["On sale", events.filter((e) => e.status === "published").length], ["People booked", sum((e) => e.sold)], ["Revenue", formatInr(sum((e) => e.revenue))], ["Refunds due", sum((e) => e.refundsDue)]]} />
      <div className={styles.panel}>
        {events.length === 0 ? (
          <p className={styles.muted}>No events yet. Create the first one.</p>
        ) : (
          <div className={styles.scroll}>
            <table className={styles.table}>
              <thead><tr><th>Event</th><th>Status</th><th>Next date</th><th className={styles.num}>Booked</th><th className={styles.num}>Revenue</th><th className={styles.num}>Refunds due</th></tr></thead>
              <tbody>
                {events.map((e) => (
                  <tr key={e.id}>
                    <td><Link href={`/events/${e.id}`}>{e.title}</Link></td>
                    <td><Status of={e.status} /></td>
                    <td>{e.nextDate ? formatWhen(e.nextDate.toISOString()) : "—"}</td>
                    <td className={styles.num}>{e.sold} of {e.capacity}</td>
                    <td className={styles.num}>{formatInr(e.revenue)}</td>
                    <td className={styles.num}>{e.refundsDue ? <Link href={`/events/${e.id}/bookings`}>{e.refundsDue}</Link> : "0"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
