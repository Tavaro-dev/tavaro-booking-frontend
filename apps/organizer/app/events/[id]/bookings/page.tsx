import Link from "next/link";
import { notFound } from "next/navigation";
import { getEventAdmin, listBookings } from "@tavaro/core/organizer";
import { formatInr, formatWhen } from "@tavaro/ui/format";
import { ActionForm, Field } from "@tavaro/ui/ActionForm";
import styles from "@tavaro/ui/admin.module.css";
import { Status } from "@/components/bits";
import { requireStaff } from "@/lib/session";
import { cancelBookingAction, markRefundedAction } from "../../../actions";

const LIMIT = 200;

export default async function BookingsPage(props: PageProps<"/events/[id]/bookings">) {
  await requireStaff();
  const { id } = await props.params;
  const { q } = await props.searchParams;
  const search = typeof q === "string" ? q : "";
  const [event, bookings] = await Promise.all([getEventAdmin(id), listBookings(id, search, LIMIT)]);
  if (!event) notFound();
  return (
    <>
      <Link href={`/events/${id}`} className="text-link">← {event.title}</Link>
      <div className={styles.head}>
        <h1 className="display-3 step-title">Bookings &amp; attendees</h1>
        <a href={`/events/${id}/bookings/export`} className="btn sm">Download CSV</a>
      </div>
      <form className={styles.row}>
        <Field label="Search name, email, phone or reference" name="q" type="search" defaultValue={search} />
        <button type="submit" className="btn solid sm">Search</button>
      </form>
      <div className={styles.panel}>
        {bookings.length === 0 ? (
          <p className={styles.muted}>{search ? "Nothing matches that search." : "No bookings yet."}</p>
        ) : (
          <div className={styles.scroll}>
            <table className={styles.table}>
              <thead><tr><th>Booking</th><th>Guest</th><th>Date and tickets</th><th className={styles.num}>Arrived</th><th className={styles.num}>Total</th><th>Status</th><th aria-label="Actions" /></tr></thead>
              <tbody>
                {bookings.map((b) => (
                  <tr key={b.id}>
                    <td>{b.code}<br /><span className={styles.muted}>{formatWhen(b.paidAt.toISOString())}</span></td>
                    <td>{b.name}<br /><span className={styles.muted}>{b.email}<br />{b.phone}</span></td>
                    <td>{formatWhen(b.startsAt.toISOString())}<br /><span className={styles.muted}>{b.tickets}</span></td>
                    <td className={styles.num}>{b.arrived} of {b.people}</td>
                    <td className={styles.num}>{formatInr(b.total)}</td>
                    <td><Status of={b.status} />{b.status === "refund_due" && <><br /><span className={styles.muted}>Payment {b.paymentId}</span></>}</td>
                    <td>
                      {b.status === "paid" && <ActionForm key="cancel" action={cancelBookingAction} id={b.id} submit="Cancel" plain confirm={`Cancel ${b.name}'s booking? Their tickets stop working and ${formatInr(b.total)} becomes due as a refund. This can't be undone.`} />}
                      {b.status === "refund_due" && <ActionForm key="refund" action={markRefundedAction} id={b.id} submit="Mark refunded" plain confirm={`Only do this after sending ${formatInr(b.total)} back in Razorpay. Mark it as refunded?`} />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {bookings.length === LIMIT && <p className={styles.muted}>Showing the newest {LIMIT}. Search, or download the CSV for all.</p>}
          </div>
        )}
      </div>
    </>
  );
}
