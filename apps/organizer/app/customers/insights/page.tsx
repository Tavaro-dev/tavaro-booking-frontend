import Link from "next/link";
import { getCustomerInsights } from "@tavaro/core/organizer";
import { formatInr } from "@tavaro/ui/format";
import { CustomersHead } from "@/components/CustomersHead";
import ev from "@/components/event.module.css";
import { Table } from "@/components/Money";
import styles from "@/components/money.module.css";
import ui from "@/components/ui.module.css";
import { requireStaff } from "@/lib/session";

export const metadata = { title: "Customer insights | Tavaro Organizer" };

const n = (x: number) => x.toLocaleString("en-IN");
const share = (part: number, of: number) => (of ? `${Math.round((part / of) * 100)}%` : "None yet");
const monthOf = (x: string) => new Date(`${x}-15T12:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });

/** What all customers together show. Each name opens the list of just those people. */
export default async function InsightsPage() {
  await requireStaff();
  const { totals: t, cities, events, months, offers } = await getCustomerInsights();
  const who = (name: string, text: string, value: string) => <Link key="link" href={`/customers?${new URLSearchParams({ [name]: value })}`}>{text}</Link>;
  return (
    <>
      <CustomersHead insights />
      {!t.people ? (
        <section className={ui.blank}><h2>Nothing to show yet</h2><p>Come back after guests book.</p></section>
      ) : (
        <>
          <section className={`${ui.house} ${styles.total}`} aria-label="All customers">
            <dl className={ev.sums}>
              <div><dt>Came back</dt><dd>{share(t.back, t.people)}</dd><dd>{n(t.back)} of {n(t.people)} customers</dd></div>
              <div><dt>Came after booking</dt><dd>{share(t.came, t.came + t.missed)}</dd><dd>{t.came + t.missed ? `${n(t.missed)} ${t.missed === 1 ? "booking" : "bookings"} missed` : "Once guests are scanned in"}</dd></div>
              <div><dt>Want news and offers</dt><dd>{n(t.news)}</dd><dd>{t.asked ? `Of ${n(t.asked)} asked` : "Nobody has been asked yet"}</dd></div>
            </dl>
          </section>
          <div className={styles.sheets}>
            <Table title="Events that bring people back" cols={[["Event"], ["Customers", true], ["New", true], ["Been before", true], ["Didn't come", true]]}
              rows={events.map((x) => ({ key: x.id, cells: [who("event", x.title, x.id), n(x.people), n(x.fresh), share(x.people - x.fresh, x.people), x.came + x.missed ? share(x.missed, x.came + x.missed) : "Not known"] }))} />
            <Table title="Where they live" note={cities.length ? undefined : "No customer gave a city yet."} cols={[["City"], ["Customers", true], ["Came back", true], ["Spent", true]]}
              rows={cities.map((x) => ({ key: x.city, cells: [who("city", x.city, x.city), n(x.people), n(x.back), formatInr(x.spent)] }))} />
            <Table title="Offers that work" note={offers.length ? undefined : "Nobody used an offer or code yet."} cols={[["Offer or code"], ["Bookings", true], ["Tickets", true]]}
              rows={offers.map((x) => ({ key: x.name, cells: [x.name, n(x.bookings), n(x.tickets)] }))} />
            <Table title="New and returning each month" cols={[["Month"], ["Customers", true], ["New", true], ["Returning", true]]}
              rows={months.map((x) => ({ key: x.month, cells: [monthOf(x.month), n(x.people), n(x.fresh), n(x.people - x.fresh)] }))} />
          </div>
        </>
      )}
    </>
  );
}
