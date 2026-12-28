import Link from "next/link";
import { getReport, listEvents, listUnpaid, pageOfBookings } from "@tavaro/core/organizer";
import { formatInr } from "@tavaro/ui/format";
import { Checklist } from "@/components/Checklist";
import styles from "@/components/home.module.css";
import { NextEvent } from "@/components/NextEvent";
import { SalesChart } from "@/components/SalesChart";
import { ticketsText } from "@/lib/events";
import { weeks } from "@/lib/home";
import { addDays, barsOf } from "@/lib/range";
import { teamSettings } from "@/lib/team";
import { indiaAt, indiaNow, showTime } from "@/lib/tickets";
import { requireStaff } from "@/lib/session";

export const metadata = { title: "Dashboard | Tavaro Organizer" };

const TEMPLATES = [["concert", "Concert"], ["workshop", "Workshop"], ["party", "Party"]] as const;

const SAID = { paid: "booked", refund_due: "cancelled", refunded: "was refunded for", cancelled: "cancelled", unfinished: "started booking" };

export default async function Dashboard() {
  const staff = await requireStaff();
  const now = indiaNow();
  const today = now.slice(0, 10);
  const range = { from: addDays(today, -13), to: today };
  const [events, report, latest, settings, holds] = await Promise.all([listEvents(), getReport(range), pageOfBookings(null, { per: 6 }), teamSettings(), listUnpaid()]);
  const bars = barsOf(report.days, range);
  const { last, before } = weeks(bars.map((x) => x.people));
  const sum = (of: (e: (typeof events)[number]) => number) => events.reduce((n, e) => n + of(e), 0);
  // The booking system lists events by when they were made.
  const [next, ...others] = events.flatMap((e) => (e.status === "published" && e.nextDate ? [{ ...e, start: indiaAt(e.nextDate.getTime()) }] : [])).sort((a, b) => a.start.localeCompare(b.start));
  const later = others.slice(0, 4);
  const due = sum((e) => e.refundsDue);
  const asked = latest.sums.asked ?? 0;
  const waiting = holds.filter((h) => h.status === "unpaid").length;
  const todo = [
    asked > 0 && [`Answer ${asked.toLocaleString("en-IN")} refund ${asked === 1 ? "request" : "requests"}`, "/bookings?status=asked"],
    due > 0 && [`Send ${due.toLocaleString("en-IN")} ${due === 1 ? "refund" : "refunds"}`, "/bookings?status=refund_due"],
    waiting > 0 && [`${waiting.toLocaleString("en-IN")} ${waiting === 1 ? "booking is" : "bookings are"} waiting for payment`, "/bookings?status=waiting"],
  ].filter((x) => x !== false);
  const numbers = [
    ["People booked", sum((e) => e.sold), "/bookings"],
    ["Revenue", formatInr(sum((e) => e.revenue)), "/finance"],
    ["Events on sale", events.filter((e) => e.status === "published").length, "/"],
    ["Refunds due", due, "/bookings?status=refund_due"],
  ] as const;
  return (
    <div className={styles.home}>
      <div className={styles.hello}>
        <h1 className="display-3">Hello, {staff.name.split(" ")[0]}</h1>
        <Link href="/events/build?template=blank" className="btn solid sm">Create event</Link>
      </div>

      <ul className={styles.numbers} aria-label="All your events">
        {numbers.map(([label, value, href]) => <li key={label}><Link href={href}>{label}<strong>{value}</strong></Link></li>)}
      </ul>

      <div className={styles.columns}>
        <div>
          <NextEvent event={next} now={now} />

          <section className={styles.card}>
            {report.totals.bookings > 0
              ? <SalesChart title="Tickets sold" bars={bars} note={`${last.toLocaleString("en-IN")} ${last === 1 ? "person" : "people"} booked in the last 7 days, ${before.toLocaleString("en-IN")} in the 7 before`} />
              : <><h2>Tickets sold</h2><p className={styles.note}>{latest.total ? "Nobody booked in the last 14 days." : "No ticket sales yet. They show up here after guests book."}</p></>}
          </section>

          <section className={styles.card}>
            <h2>Recent activity</h2>
            {latest.rows.length ? (
              <ul className={styles.feed}>{latest.rows.map((x) => (
                <li key={x.id}><p><Link href={`/customers/${x.id}`}>{x.name}</Link> {SAID[x.status]} {ticketsText(x.tickets)} for {x.event}{x.status === "refund_due" && ". The refund isn't finished"}</p><time>{showTime(indiaAt(x.paidAt.getTime()))}</time></li>
              ))}</ul>
            ) : <p className={styles.note}>Nothing has happened yet.</p>}
          </section>
        </div>

        <div>
          <section className={`${styles.card} ${styles.urgent}`}>
            <h2>To do</h2>
            {todo.length ? <ul className={styles.links}>{todo.map(([text, href]) => <li key={href}><Link href={href}>{text}</Link></li>)}</ul> : <p className={styles.note}>Nothing is waiting for you.</p>}
          </section>

          {later.length > 0 && (
            <section className={styles.card}>
              <h2>Coming up next</h2>
              <ul className={styles.links}>{later.map((e) => <li key={e.id}><Link href={`/events/${e.id}`}>{e.title}<small>{showTime(e.start)}, {e.sold.toLocaleString("en-IN")} booked</small></Link></li>)}</ul>
            </section>
          )}

          <Checklist admin={staff.role === "admin"} onSale={events.some((e) => e.status === "published")} settings={settings} />

          <section className={styles.card}>
            <h2>Start from a template</h2>
            <p className={styles.note}>We fill in a first draft that you can change.</p>
            <ul className={styles.links}>
              {TEMPLATES.map(([k, label]) => <li key={k}><Link href={`/events/build?template=${k}`}>{label}</Link></li>)}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
