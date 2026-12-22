import Link from "next/link";
import { notFound } from "next/navigation";
import { getEventAdmin, type EventAdmin } from "@tavaro/core/organizer";
import { formatInr, formatWhen } from "@tavaro/ui/format";
import { ActionForm, Field } from "@tavaro/ui/ActionForm";
import styles from "@tavaro/ui/admin.module.css";
import { Stats, Status } from "@/components/bits";
import { EventForm } from "@/components/EventForm";
import { requireStaff } from "@/lib/session";
import * as act from "../../actions";

function TicketFields({ type }: { type?: EventAdmin["ticketTypes"][number] }) {
  return (
    <>
      <Field label="Name" name="name" required maxLength={80} defaultValue={type?.name} />
      <Field label="Description" name="description" maxLength={200} defaultValue={type?.description} />
      <Field label="Price (₹)" name="price" required inputMode="decimal" defaultValue={type && String(type.price / 100)} />
      <Field label="People per ticket" name="admits" type="number" min={1} max={20} required defaultValue={type?.admits ?? 1} />
      <Field label="Limit per date" name="quantity" type="number" min={0} placeholder="No limit" defaultValue={type?.quantity ?? ""} />
    </>
  );
}

export default async function EventPage(props: PageProps<"/events/[id]">) {
  await requireStaff();
  const event = await getEventAdmin((await props.params).id);
  if (!event) notFound();
  const { slots, ticketTypes, status } = event;
  const sum = (of: (s: (typeof slots)[number]) => number) => slots.reduce((n, s) => n + of(s), 0);
  const open = status !== "cancelled";

  return (
    <>
      <Link href="/" className="text-link">← Events</Link>
      <div className={styles.head}>
        <div>
          <h1 className="display-3 step-title">{event.title}</h1>
          <Status of={status} />
        </div>
        <Link href={`/events/${event.id}/bookings`} className="btn sm">Bookings &amp; Attendees</Link>
      </div>

      <Stats items={[["People booked", `${sum((s) => s.sold)} of ${sum((s) => s.capacity)}`], ["Arrived", sum((s) => s.arrived)], ["Paying now", sum((s) => s.held)], ["Revenue", formatInr(sum((s) => s.revenue))]]} />

      {open && (
        <section className={styles.panel}>
          <h2 className="display-3">{status === "draft" ? "Put on sale" : "On sale"}</h2>
          {status === "draft" ? (
            <ActionForm key="publish" action={act.publishAction} id={event.id} submit="Publish">
              <p className={styles.muted}>Guests will see it on the Tavaro site and can book. It needs a photo, a date and a ticket.</p>
            </ActionForm>
          ) : (
            <ActionForm key="unpublish" action={act.unpublishAction} id={event.id} submit="Take Off Sale">
              <p className={styles.muted}>Hides it from both websites and stops new bookings. Tickets already sold stay valid.</p>
            </ActionForm>
          )}
        </section>
      )}

      <section className={styles.panel}>
        <h2 className="display-3">Dates</h2>
        {slots.length > 0 && (
          <div className={styles.scroll}>
            <table className={styles.table}>
              <thead><tr><th>Date</th><th className={styles.num}>Booked</th><th className={styles.num}>Arrived</th><th className={styles.num}>Paying now</th><th className={styles.num}>Revenue</th><th>Capacity (people)</th><th aria-label="Actions" /></tr></thead>
              <tbody>
                {slots.map((s) => (
                  <tr key={s.id}>
                    <td>{formatWhen(s.startsAt.toISOString())}</td>
                    <td className={styles.num}>{s.sold}</td>
                    <td className={styles.num}>{s.arrived}</td>
                    <td className={styles.num}>{s.held}</td>
                    <td className={styles.num}>{formatInr(s.revenue)}</td>
                    <td>
                      {open ? (
                        <ActionForm action={act.setCapacityAction} id={s.id} submit="Save" plain className={styles.row}>
                          <span className="field"><input name="capacity" type="number" min={1} required defaultValue={s.capacity} aria-label={`Capacity on ${formatWhen(s.startsAt.toISOString())}`} /></span>
                        </ActionForm>
                      ) : s.capacity}
                    </td>
                    <td>{open && <ActionForm action={act.deleteSlotAction} id={s.id} submit="Delete" plain confirm={`Delete ${formatWhen(s.startsAt.toISOString())}?`} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {open && (
          <ActionForm action={act.addSlotAction} id={event.id} submit="Add Date" small clear className={`${styles.row} ${styles.item}`}>
            <Field label="Date and time (India)" name="startsAt" type="datetime-local" required />
            <Field label="Capacity (people)" name="capacity" type="number" min={1} required />
          </ActionForm>
        )}
      </section>

      <section className={styles.panel}>
        <h2 className="display-3">Tickets</h2>
        {ticketTypes.map((t) => (
          <div className={styles.item} key={t.id}>
            <p className={styles.muted}>{t.name}: {t.sold} sold · {formatInr(t.revenue)}</p>
            {open && (
              <>
                <ActionForm action={act.updateTicketTypeAction} id={t.id} submit="Save" small className={styles.row}><TicketFields type={t} /></ActionForm>
                <ActionForm action={act.deleteTicketTypeAction} id={t.id} submit="Delete" plain confirm={`Delete ${t.name}?`} />
              </>
            )}
          </div>
        ))}
        {open && (
          <div className={styles.item}>
            <p className={styles.muted}>Add a ticket. New prices apply to new bookings only.</p>
            <ActionForm action={act.addTicketTypeAction} id={event.id} submit="Add Ticket" small clear className={styles.row}><TicketFields /></ActionForm>
          </div>
        )}
      </section>

      {open && (
        <>
          <section className={styles.panel}>
            <h2 className="display-3">Details</h2>
            <EventForm event={event} />
          </section>
          <section className={styles.panel}>
            <h2 className="display-3">Cancel the event</h2>
            <ActionForm action={act.cancelEventAction} id={event.id} submit="Cancel Event" confirm={`Cancel ${event.title} for good? Every ticket stops working and every paid booking becomes due a refund. This can't be undone.`}>
              <p className={styles.muted}>This can&apos;t be undone. All tickets stop working and every paid booking is listed as due a refund. Guests are not told automatically yet.</p>
            </ActionForm>
          </section>
        </>
      )}
    </>
  );
}
