import Link from "next/link";
import { getReport } from "@tavaro/core/organizer";
import ui from "@/components/ui.module.css";
import admin from "@tavaro/ui/admin.module.css";
import { formatInr } from "@tavaro/ui/format";
import ev from "@/components/event.module.css";
import { Days, fileOf, Table } from "@/components/Money";
import styles from "@/components/money.module.css";
import { SalesChart } from "@/components/SalesChart";
import { listAsk } from "@/lib/ask";
import { barsOf, rangeOf } from "@/lib/range";
import { requireStaff } from "@/lib/session";
import { indiaNow } from "@/lib/tickets";

export const metadata = { title: "Reports | Tavaro Organizer" };

const n = (x: number) => x.toLocaleString("en-IN");

export default async function ReportsPage(props: PageProps<"/reports">) {
  const file = (await requireStaff()).blocked?.includes("export") ? () => undefined : fileOf;
  const { one } = await listAsk(await props.searchParams);
  const today = indiaNow().slice(0, 10);
  const range = rangeOf(one("from"), one("to"), today);
  const { totals: t, days, events, tickets } = await getReport(range);
  return (
    <>
      <div className={admin.head}><h1 className="display-3">Reports</h1></div>
      <Days range={range} today={today} />
      {!events.length ? (
        <section className={ui.blank}><h2>No bookings in this time</h2><p>Choose other days, or come back after guests book.</p></section>
      ) : (
        <>
          <section className={`${ui.house} ${styles.total}`} aria-label="Bookings in this time">
            <dl className={ev.sums}>
              <div><dt>People booked</dt><dd>{n(t.people)}</dd><dd>From {n(t.bookings)} {t.bookings === 1 ? "booking" : "bookings"}</dd></div>
              <div><dt>Arrived so far</dt><dd>{n(t.arrived)}</dd><dd>{t.people ? `${Math.round((t.arrived / t.people) * 100)}% of the people booked` : "Nobody is booked"}</dd></div>
              <div><dt>Average booking</dt><dd>{t.bookings ? formatInr(Math.round((t.taken - t.refunded - t.due) / t.bookings)) : "None"}</dd><dd>{t.discount ? `After ${formatInr(t.discount)} in discounts` : "No discounts were used"}</dd></div>
            </dl>
          </section>
          <div className={styles.sheets}>
            <div className={admin.panel}><SalesChart key={`${range.from} ${range.to}`} title="Bookings over time" bars={barsOf(days, range)} />{file("days", range) && <p><a className={ui.link} href={file("days", range)}>Download each day</a></p>}</div>
            <Table title="Events" file={file("events", range)} cols={[["Event"], ["Bookings", true], ["People", true], ["Arrived", true], ["Paid", true]]}
              rows={events.filter((x) => x.bookings > 0).map((x) => ({ key: x.id, cells: [<Link key="link" href={`/events/${x.id}`}>{x.title}</Link>, n(x.bookings), n(x.people), n(x.arrived), formatInr(x.taken - x.refunded - x.due)] }))} />
            <Table title="Tickets" file={file("tickets", range)} note={tickets.length ? undefined : "Every booking in this time was refunded or cancelled."} cols={[["Ticket"], ["Event"], ["Sold", true], ["Paid", true]]}
              rows={tickets.map((x, i) => ({ key: String(i), cells: [x.name, x.event, n(x.sold), formatInr(x.taken)] }))} />
            <p className={admin.muted}>Days are when a guest booked, not when the event is. Refunded and cancelled bookings are left out.</p>
          </div>
        </>
      )}
    </>
  );
}
