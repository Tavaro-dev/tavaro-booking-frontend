"use client";

import { Fragment, useState, type ReactNode } from "react";
import { formatInr } from "@tavaro/ui/format";
import type { Booked, Hold, Shown, Tab } from "@/lib/bookings-page";
import { dateParts, finds, ticketsText } from "@/lib/events";
import { paidByText } from "@/lib/phone";
import { indiaAt, showTime } from "@/lib/tickets";
import { Status } from "./bits";
import { Everything, GuestDetails, HoldDetails } from "./GuestDetails";
import { useCan } from "./Me";
import { ServerPager } from "./Pages";
import { Said } from "./screen";
import { Search } from "./Search";
import { useAsk } from "./useAsk";
import ui from "./ui.module.css";
import site from "./site.module.css";
import styles from "./bookings.module.css";

const TABS: [Tab, string][] = [["all", "All"], ["paid", "Paid"], ["waiting", "Waiting for payment"], ["unfinished", "Didn't pay"], ["asked", "Refund requests"], ["refund_due", "Refund due"], ["refunded", "Refunded"], ["cancelled", "Cancelled"]];
const n = (x: number) => x.toLocaleString("en-IN");
const count = (x: number) => `${n(x)} ${x === 1 ? "booking" : "bookings"}`;

const gone = (x: Booked) => x.status === "refunded" || x.status === "cancelled";
/** What else there is to see when it opens: "2 people, 1 add-on, 3 answers". */
const more = (x: Booked) => ([[x.people, "person", "people"], [x.extras.length, "add-on", "add-ons"], [x.answers.length, "answer", "answers"]] as const).filter(([many]) => many).map(([many, one, all]) => `${n(many)} ${many === 1 ? one : all}`).join(", ");

/** "Today", "Yesterday" or the day in full. */
function dayOf(at: string, now: string) {
  const ago = (Date.parse(now.slice(0, 10)) - Date.parse(at.slice(0, 10))) / 86_400_000;
  const d = dateParts(at);
  return ago === 0 ? "Today" : ago === 1 ? "Yesterday" : `${d.weekday}, ${d.day} ${d.month}`;
}

/** The totals, then every booking a page at a time. For one event (`event`) they are under the date they are for, and over all events under the day they came in. Pressing one opens it, with what the team can do about it. */
export function Bookings({ event, found, holds, look: { q, at, per, tab, full }, now }: Shown & { event?: string }) {
  const { ask, busy } = useAsk();
  const mayDownload = useCan("export");
  const [said, setSaid] = useState("");
  const [open, setOpen] = useState<{ booking: Booked } | { hold: Hold } | null>(null);
  const { sums } = found;
  const booked = sums.paid + sums.refund_due + sums.refunded + sums.cancelled;
  if (!booked && !holds.length && !sums.unfinished) return <><Said text={said} /><section className={ui.blank}><h2>No bookings yet</h2><p>Each guest shows up here as soon as they book. When someone calls instead, use Add booking.</p></section></>;

  const see = (status: Tab) => ask({ status: status === "all" ? "" : status, q: "", at: "" });
  const tabs = TABS.map(([v, label]) => ({ v, label, count: v === "all" ? booked + holds.length : v === "waiting" ? holds.length : sums[v] })).filter((t) => t.v === "all" || t.count > 0 || t.v === tab);
  const came = new Map(found.dates.map((x) => [indiaAt(Date.parse(x.at)), x]));
  const dates = event ? [...new Set([...came.keys(), ...holds.map((h) => h.at)])].sort() : [];
  const day = at && indiaAt(Date.parse(at));
  const unpaid = (tab === "waiting" || (tab === "all" && !found.page) ? holds : []).filter((h) => (!day || h.at === day) && finds(q, [h.contactName, h.contactEmail, h.tickets], h.contactPhone));
  const rows = tab === "waiting" ? [] : found.rows;
  const groups = [...Map.groupBy(rows, (x) => (event ? x.at : x.paid.slice(0, 10)))].map(([key, list]) => {
    const { people = 0, arrived = 0 } = came.get(key) ?? {};
    const d = dateParts(list[0].at);
    return [key, event ? `${d.weekday}, ${d.day} ${d.month}, ${d.time}` : dayOf(list[0].paid, now), event && people > 0 && tab !== "unfinished" ? `${n(arrived)} of ${n(people)} arrived` : "", list] as const;
  });
  const owing = holds.filter((h) => h.status === "unpaid");
  const close = () => setOpen(null);
  const done = (text: string) => { close(); setSaid(text); };

  return (
    <>
      <dl className={styles.totals} aria-label="Totals">
        {event
          ? <div><dt>People coming</dt><dd>{n(sums.people)}</dd><dd>From {count(sums.paid)}</dd></div>
          : <div><dt>Last 7 days</dt><dd>{n(sums.week)}</dd><dd>{sums.week === 1 ? "person" : "people"} booked, {n(sums.people)} in all</dd></div>}
        <div><dt>Paid</dt><dd>{formatInr(sums.taken)}</dd><dd>{sums.direct ? `${formatInr(sums.direct)} of it to you directly` : "Before fees"}</dd></div>
        <div data-none={owing.length ? undefined : ""}><dt>Waiting for payment</dt><dd>{owing.length ? formatInr(owing.reduce((sum, h) => sum + h.total, 0)) : "None"}</dd><dd>{owing.length ? <button type="button" onClick={() => see("waiting")}>See {count(owing.length)}</button> : "Nobody owes you"}</dd></div>
        <div data-none={sums.due ? undefined : ""}><dt>Refunds to send</dt><dd>{sums.due ? formatInr(sums.owed) : "None"}</dd><dd>{sums.due ? <button type="button" onClick={() => see("refund_due")}>See {count(sums.due)}</button> : "Nobody is waiting"}</dd></div>
      </dl>

      <div className={site.bar} data-rows="">
        <div className={`${ui.tabs} ${site.tabs}`} role="group" aria-label="Show bookings">
          {tabs.map((t) => <button key={t.v} type="button" aria-pressed={tab === t.v} onClick={() => ask({ status: t.v === "all" ? "" : t.v })}>{t.label} <span>{n(t.count)}</span></button>)}
        </div>
        <div className={`${ui.filters} ${styles.find}`}>
          <Search q={q} onAsk={(x) => ask({ q: x })} placeholder="Name, phone, booking or ticket code" aria-label="Search bookings by name, phone, email, booking number or ticket code" />
          {dates.length > 1 && <select aria-label="Date" value={day} onChange={(e) => ask({ at: e.target.value && (came.get(e.target.value)?.at ?? new Date(`${e.target.value}+05:30`).toISOString()) })}><option value="">Every date</option>{dates.map((x) => <option key={x} value={x}>{showTime(x)}</option>)}</select>}
          <div className={styles.view} role="group" aria-label="How much to show">
            {([["Short list", ""], ["Everything", "full"]] as const).map(([label, view]) => <button key={label} type="button" aria-pressed={full === !!view} onClick={() => ask({ view, page: found.page ? String(found.page + 1) : "" })}>{label}</button>)}
          </div>
          {rows.length > 0 && mayDownload && <a href={`/bookings/export?${new URLSearchParams({ event: event ?? "", q, at, status: tab === "all" ? "" : tab })}`} className={ui.link}>Download</a>}
        </div>
      </div>

      <Said text={said} />

      {tab === "unfinished" && rows.length > 0 && <p className={ui.note}>Guests who filled in their details in the last 30 days, but didn&apos;t pay in time. Anyone who booked after all is left out.</p>}

      {rows.length > 0 && full ? groups.map(([key, title, note, list]) => (
        <Fragment key={key}>
          {key === groups[0][0] && unpaid.length > 0 && <p className={ui.note}>{count(unpaid.length)} waiting for payment. <button type="button" className={ui.link} onClick={() => see("waiting")}>See who</button></p>}
          <section className={styles.full} aria-busy={busy}>
            <header><h2>{title}</h2>{note && <p>{note}</p>}</header>
            <ul>{list.map((x) => (
              <li key={x.id} data-off={gone(x) ? "" : undefined}>
                <header>
                  <div><h3><button type="button" aria-haspopup="dialog" onClick={() => setOpen({ booking: x })}>{x.name}</button></h3>{!event && <p>{x.event}</p>}</div>
                  <Status of={x.refunding ? "refunding" : x.refundAsk ? "asked" : x.status} />
                </header>
                <Everything x={x} />
              </li>
            ))}</ul>
          </section>
        </Fragment>
      )) : rows.length + unpaid.length > 0 ? (
        <table className={styles.list} aria-label="Bookings" aria-busy={busy}>
          <thead><tr><th>Guest</th>{!event && <th>Event</th>}<th>Tickets</th><th>Booked</th>{event && <th>Arrived</th>}<th>Total</th><th>Status</th><th aria-label="Details" /></tr></thead>
          {unpaid.length > 0 && (
            <Group title="Waiting for payment" note="Tickets are held until the time runs out">{unpaid.map((h) => (
              <Row key={h.id} name={h.contactName} phone={h.contactPhone} email={h.contactEmail} event={event ? undefined : h.event} at={h.at} tickets={h.tickets || `${h.quantity} ${h.ticketName}`} total={h.total}
                booked={h.status === "late" ? <>Back on sale</> : h.left && <><b data-soon={h.left.soon ? "" : undefined}>{h.left.text}</b><small>to pay</small></>}
                note={event && `For ${showTime(h.at)}`} arrived={event && ""} status={<Status of={h.status === "late" ? "late" : "unpaid"} />} onOpen={() => setOpen({ hold: h })} />
            ))}</Group>
          )}
          {groups.map(([key, title, note, list]) => (
              <Group key={key} title={title} note={note}>{list.map((x) => (
                <Row key={x.id} name={x.name} phone={x.phone} email={x.email} event={event ? undefined : x.event} at={x.at} tickets={x.tickets} note={more(x)} total={x.total} way={x.paidBy === "online" ? "Online" : paidByText(x.paidBy)} off={gone(x)}
                  booked={<>{event ? showTime(x.paid) : dateParts(x.paid).time}<small>{x.code}</small></>} arrived={event && (x.status === "paid" ? `${x.arrived} of ${x.people}` : "")}
                  status={<><Status of={x.refunding ? "refunding" : x.refundAsk ? "asked" : x.status} />{x.ticketsUnsent && <small data-bad="">Email not sent</small>}</>} onOpen={() => setOpen({ booking: x })} />
              ))}</Group>
          ))}
        </table>
      ) : tab === "waiting" && !q && !day
        ? <section className={ui.blank}><h2>Nobody is waiting to pay</h2><p>When you add a booking and send a payment link, it stays here until they pay.</p></section>
        : <section className={ui.blank}><h2>No booking matches that</h2><p>Check the spelling, or show every booking again.</p><button type="button" className="btn outline sm" onClick={() => see("all")}>Show all bookings</button></section>}
      {tab !== "waiting" && <ServerPager total={found.total} per={per} page={found.page} />}

      {open && ("hold" in open
        ? <HoldDetails h={open.hold} onDone={done} onClose={close} />
        : <GuestDetails x={open.booking} event={open.booking.event} onDone={done} onClose={close} />)}
    </>
  );
}

const Group = ({ title, note, children }: { title: string; note: string; children: ReactNode }) => (
  <tbody><tr><th colSpan={7} scope="rowgroup"><div><h2>{title}</h2>{note && <p>{note}</p>}</div></th></tr>{children}</tbody>
);

/** One booking. `event` and `arrived` are each only on one of the two pages. */
function Row({ name, phone, email, event, at, tickets, note, booked, arrived, total, way, status, off, onOpen }: { name: string; phone: string; email: string; event?: string; at: string; tickets: string; note?: string; booked: ReactNode; arrived?: string; total: number; way?: string; status: ReactNode; off?: boolean; onOpen: () => void }) {
  return (
    // The button is for the keyboard. Its press comes up to the row, and picking out text to copy doesn't open anything.
    <tr data-off={off ? "" : undefined} onClick={() => { if (!getSelection()?.toString()) onOpen(); }}>
      <td data-of="who"><button type="button" aria-haspopup="dialog">{name}</button><small>{phone && <span>{phone}</span>}{email && <span>{email}</span>}</small></td>
      {event !== undefined && <td data-of="event">{event}<small>For {showTime(at)}</small></td>}
      <td data-of="tickets">{ticketsText(tickets)}{note && <small>{note}</small>}</td>
      <td data-of="booked">{booked}</td>
      {arrived !== undefined && <td data-of="arrived">{arrived}</td>}
      <td data-of="total"><strong>{total ? formatInr(total) : "Free"}</strong>{total > 0 && way && <small>{way}</small>}</td>
      <td data-of="status">{status}</td>
      <td data-of="more"><span aria-hidden="true">Details</span></td>
    </tr>
  );
}
