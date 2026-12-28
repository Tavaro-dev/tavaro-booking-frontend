import Link from "next/link";
import { getReport } from "@tavaro/core/organizer";
import ui from "@/components/ui.module.css";
import admin from "@tavaro/ui/admin.module.css";
import { formatInr } from "@tavaro/ui/format";
import { Status } from "@/components/bits";
import ev from "@/components/event.module.css";
import { Days, fileOf, kept, money, Table } from "@/components/Money";
import styles from "@/components/money.module.css";
import { SalesChart } from "@/components/SalesChart";
import { listAsk } from "@/lib/ask";
import { feeOn } from "@/lib/finance";
import { paidByText } from "@/lib/phone";
import { barsOf, rangeOf } from "@/lib/range";
import { requireStaff } from "@/lib/session";
import { indiaAt, indiaNow, showTime } from "@/lib/tickets";

export const metadata = { title: "Finance | Tavaro Organizer" };

export default async function FinancePage(props: PageProps<"/finance">) {
  const { fee, blocked } = await requireStaff();
  const file = blocked?.includes("export") ? () => undefined : fileOf;
  const { one } = await listAsk(await props.searchParams);
  const today = indiaNow().slice(0, 10);
  const range = rangeOf(one("from"), one("to"), today);
  const { totals: t, days, events, ways, refunds } = await getReport(range);
  const direct = t.taken - t.online;
  return (
    <>
      <div className={admin.head}><h1 className="display-3">Finance</h1></div>
      <Days range={range} today={today} />
      <section className={`${ui.house} ${styles.total}`} aria-label="Money in this time">
        <dl className={ev.sums}>
          <div><dt>Guests paid</dt><dd>{money(t.taken)}</dd><dd>{direct > 0 ? `${money(t.online)} online, ${formatInr(direct)} to you directly` : "All of it online"}</dd></div>
          <div><dt>Refunds</dt><dd>{money(t.refunded + t.due)}</dd><dd>{t.due ? `${formatInr(t.due)} still to reach guests` : t.refunded ? "All sent" : "Nobody asked for one"}</dd></div>
          <div><dt>Yours after refunds</dt><dd>{money(kept(t))}</dd><dd>{t.online ? `Before Razorpay's fee, about ${formatInr(Math.round(feeOn(t.online / 100, fee) * 100))}` : "No Razorpay fee on this"}</dd></div>
          {t.gst > 0 && <div><dt>GST in it</dt><dd>{money(t.gst)}</dd><dd>For you to file, without refunded bookings</dd></div>}
        </dl>
      </section>
      <div className={styles.sheets}>
        <div className={admin.panel}><SalesChart key={`${range.from} ${range.to}`} title="Money paid" first="taken" bars={barsOf(days, range)} /></div>
        <Table title="By event" file={file("events", range)} note={events.length ? undefined : "Nobody paid in this time."} cols={[["Event"], ["Paid", true], ["Online", true], ["GST", true], ["Refunds", true], ["After refunds", true]]}
          rows={events.map((x) => ({ key: x.id, cells: [<Link key="link" href={`/events/${x.id}`}>{x.title}</Link>, formatInr(x.taken), formatInr(x.online), money(x.gst), money(x.refunded + x.due), formatInr(kept(x))] }))} />
        {ways.length > 0 && <Table title="How guests paid" cols={[["Paid"], ["Bookings", true], ["Amount", true]]} rows={ways.map((x) => ({ key: x.way, cells: [paidByText(x.way), x.bookings, formatInr(x.taken)] }))} />}
        <Table title="Refunds" file={file("refunds", range)} note={!refunds.length ? "No refunds for bookings paid in this time." : refunds.length >= 200 ? "The first 200. Choose fewer days to see the rest." : "For bookings that were paid in this time."} cols={[["Guest"], ["Event"], ["Amount", true], ["Status"]]}
          rows={refunds.map((x) => ({ key: x.code, cells: [<>{x.name}<small>{x.code}, paid {showTime(indiaAt(Date.parse(x.paidAt)))}</small></>, <Link key="link" href={`/events/${x.eventId}/bookings?q=${x.code}`}>{x.event}</Link>, formatInr(x.total), <Status key="status" of={x.state} />] }))} />
        <p className={admin.muted}>Razorpay sends online payments to your bank, less its fees, usually two working days after a guest pays. The exact transfers are in your Razorpay dashboard, under Settlements.</p>
      </div>
    </>
  );
}
