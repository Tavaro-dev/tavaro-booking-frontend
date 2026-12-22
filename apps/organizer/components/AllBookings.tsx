"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import admin from "@tavaro/ui/admin.module.css";
import { sure } from "@tavaro/ui/sure";
import { downloadCsv } from "@/lib/csv";
import { dateParts } from "@/lib/events";
import * as G from "@/lib/guests";
import * as O from "@/lib/orders";
import * as T from "@/lib/tickets";
import { when } from "./EventDashboard";
import { changedText, money, One, Said, sentText, what } from "./GuestPages";
import { usePages } from "./Pages";
import { FULL, useKept } from "./useKept";
import styles from "./bookings.module.css";
import ev from "./event.module.css";
import site from "./site.module.css";
import tix from "./tickets.module.css";

const START: O.Find = { q: "", event: "", days: "90", status: "", sort: "new" };
const DAYS: [string, string][] = [["90", "Last 3 months"], ["1", "Today"], ["7", "Last 7 days"], ["30", "Last 30 days"], ["", "Any time"]];
const STATUSES: [O.Find["status"], string][] = [["", "All"], ["paid", "Paid"], ["free", "Free"], ["unpaid", "Unpaid"], ["over", "Not going ahead"]];
const SORTS: [O.Find["sort"], string][] = [["new", "Newest first"], ["old", "Oldest first"], ["name", "Name"], ["most", "Highest total"]];

/** Bookings for every event. `pages` finds an event's own page by its title. */
export function AllBookings({ pages: links }: { pages: Record<string, string> }) {
  const [kept, change] = useKept();
  const [f, setF] = useState(START);
  const { cut, first } = usePages();
  const [picked, setPicked] = useState<string[]>([]);
  const [open, setOpen] = useState(useSearchParams().get("open") ?? ""); // a customer's page links straight to a booking
  const [said, setSaid] = useState("");

  const head = (button?: React.ReactNode) => <div className={admin.head}><h1 className="display-3">Bookings<span className={admin.sample}>Sample data</span></h1>{button}</div>;
  if (!kept) return head();
  const { d, past, now } = kept;
  const rows = O.allBookings(d, past, now);
  const found = O.findEntries(rows, f, now);
  const { from, to, pager } = cut(found.length);
  const shown = found.slice(from, to);
  const chosen = found.filter((r) => picked.includes(r.code) && G.canUndo(r)); // a filter also drops what it hides, so nothing unseen is refunded
  const able = shown.filter(G.canUndo);
  const all = able.length > 0 && able.every((r) => picked.includes(r.code));
  const row = rows.find((r) => r.code === open);
  const sum = O.sumOf(found);
  const anyTime = f.days ? O.findEntries(rows, { ...f, days: "" }, now).length : 0;
  const look = (part: Partial<O.Find>) => { setF({ ...f, ...part }); first(); };

  const save = (text: string, mine: Parameters<typeof change>[0], older: Parameters<typeof change>[1]) => { setSaid(change(mine, older) ? text : FULL); setOpen(""); };
  const undo = async (list: O.Entry[]) => {
    const came = d ? G.door(d, now).filter((p) => p.arrived && list.some((r) => r.code === p.code)).length : 0;
    if (!(await sure(G.undoText(list, came), G.adds(list, "online") ? "Refund" : list.length === 1 ? "Cancel booking" : "Cancel bookings", true))) return;
    const codes = (mine: boolean) => list.filter((r) => r.mine === mine).map((r) => r.code);
    const time = T.indiaNow();
    save(G.undone(list), codes(true).length ? (x) => ({ ...x, pub: G.refund(x.pub, codes(true), time) }) : null, codes(false).length ? (x) => G.refund(x, codes(false), time) : null);
    setPicked([]);
  };
  const note = (r: O.Entry, text: string, part: Partial<Pick<O.Past, "edits" | "sent">>) => {
    const join = <X extends Pick<O.Past, "edits" | "sent">>(x: X): X => ({ ...x, edits: { ...x.edits, ...part.edits }, sent: { ...x.sent, ...part.sent } });
    save(text, r.mine ? (x) => ({ ...x, guests: join(x.guests) }) : null, r.mine ? null : join);
  };
  const pageOf = (r: O.Entry) => (r.mine ? "/events/build?step=guests&tab=bookings" : links[r.event]);
  const customer = row && O.customerOf(row.phone);
  const file = () => downloadCsv("bookings.csv", [["Booking", "Booked on", "Event", "Name", "Email", "Phone", "Tickets", "People", "Total (INR)", "Status", "Payment"], ...found.map((r) => [r.code, T.showTime(r.at), r.event, r.name, r.email, r.phone, what(r), G.peopleOf(r), r.total, G.STATUS[r.status], r.pay])]);

  const day = f.sort === "new" || f.sort === "old"; // any other order mixes the days up
  const groups = day ? [...Map.groupBy(shown, (r) => r.at.slice(0, 10))] : [["", shown] as const];
  const today = now.slice(0, 10);
  const filtered = !!(f.q.trim() || f.event || f.status || f.span);

  return (
    <div className={site.page}>
      {head(<button type="button" className="btn outline sm" disabled={!found.length} onClick={file}>Download</button>)}

      <section className={`${ev.house} ${styles.sum}`} aria-label="Bookings in this time">
        <When key={f.days} f={f} bars={O.barsOf(O.findEntries(rows, { ...f, span: undefined }, now), f.days, now)} look={look} />
        <dl>
          <div><dt>Bookings</dt><dd>{sum.bookings.toLocaleString("en-IN")}</dd></div>
          <div><dt>People</dt><dd>{sum.people.toLocaleString("en-IN")}</dd></div>
          <div><dt>Refunded</dt><dd>{sum.refunds ? T.rupees(sum.refunds) : "None"}</dd></div>
          <div><dt>Sales</dt><dd>{T.rupees(sum.sales)}</dd></div>
        </dl>
      </section>

      <div className={site.bar} data-rows="">
        <div className={`${tix.tabs} ${site.tabs}`} role="group" aria-label="Show bookings">
          {STATUSES.map(([v, label]) => ({ v, label, n: O.findEntries(rows, { ...f, status: v }, now).length })).filter((t) => !t.v || t.n > 0 || t.v === f.status)
            .map((t) => <button key={t.v} type="button" aria-pressed={f.status === t.v} onClick={() => look({ status: t.v })}>{t.label} <span>{t.n}</span></button>)}
        </div>
        <div className={site.tools}>
          <input type="search" placeholder="Name, email or booking" aria-label="Search by booking, name, email or phone" value={f.q} onChange={(e) => look({ q: e.target.value })} />
          <select aria-label="Event" value={f.event} onChange={(e) => look({ event: e.target.value })}><option value="">All events</option>{O.eventsIn(rows).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
          <select aria-label="Order" value={f.sort} onChange={(e) => look({ sort: e.target.value as O.Find["sort"] })}>{SORTS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
        </div>
      </div>
      <Said text={said} />

      {groups.map(([date, list]) => {
        const p = date ? dateParts(`${date}T00:00`) : null;
        const whole = O.sumOf(date ? found.filter((r) => r.at.startsWith(date)) : []); // a day can run over two pages
        return (
          <section key={date} className={`${site.night} ${styles.day}`} aria-label={date ? T.showTime(`${date}T00:00`).split(", ")[0] : "Bookings"}>
            {p && <header><strong>{p.day}</strong><h2>{date === today ? "Today" : p.weekday}<small>{p.month}</small></h2><p>{whole.bookings} {whole.bookings === 1 ? "booking" : "bookings"}{whole.sales > 0 && `, ${T.rupees(whole.sales)}`}</p></header>}
            <ul>{list.map((r) => (
              <li key={r.code} data-off={G.holds(r) ? undefined : ""} data-on={picked.includes(r.code) && G.canUndo(r) ? "" : undefined}>
                <input type="checkbox" aria-label={`Choose ${r.name}, ${r.code}`} disabled={!G.canUndo(r)} checked={picked.includes(r.code) && G.canUndo(r)} onChange={(e) => setPicked(e.target.checked ? [...picked, r.code] : picked.filter((c) => c !== r.code))} />
                <div className={styles.who}><h3>{r.name}</h3><p>{r.email || r.phone}</p></div>
                <div className={styles.for}><strong>{r.event}</strong><p>{what(r)}</p></div>
                <div className={styles.ref}><p>{date ? dateParts(r.at).time : T.showTime(r.at)}</p><p>{r.code}</p></div>
                <div className={styles.paid}><strong>{money(r)}</strong><p data-owed={r.status === "unpaid" ? "" : undefined}>{r.status === "paid" ? r.pay : G.STATUS[r.status]}</p></div>
                <button type="button" className={styles.open} aria-label={`Open ${r.name}, ${r.code}`} onClick={() => setOpen(r.code)}>Open</button>
              </li>
            ))}</ul>
          </section>
        );
      })}

      {!shown.length && (
        <section className={tix.blank}><h2>No booking matches that</h2>
          <p>{anyTime ? `${anyTime} ${anyTime === 1 ? "booking matches" : "bookings match"} if you look further back.` : "Check the spelling, or clear the filters."}</p>
          <button type="button" className="btn outline sm" onClick={() => look(anyTime ? { days: "", span: undefined } : { ...START, days: "", span: undefined })}>{anyTime ? "Look at any time" : "Show all bookings"}</button></section>
      )}
      {filtered && shown.length > 0 && <p className={styles.clear}>Showing {found.length} of {rows.length} bookings. <button type="button" className={tix.link} onClick={() => look({ q: "", event: "", status: "", span: undefined })}>Clear filters</button></p>}
      {pager}

      {chosen.length > 0 && (
        <div className={styles.chosen} role="region" aria-label="Chosen bookings">
          <p><strong>{chosen.length} chosen</strong>{G.adds(chosen, "online") > 0 && `, ${T.rupees(G.adds(chosen, "online"))}`}</p>
          {!all && <button type="button" className={tix.link} aria-label="Choose every booking on this page" onClick={() => setPicked([...new Set([...picked, ...able.map((r) => r.code)])])}>Choose page</button>}
          <button type="button" className={tix.link} onClick={() => setPicked([])}>Clear</button>
          <button type="button" className="btn solid sm" onClick={() => undo(chosen)}>Refund or cancel</button>
        </div>
      )}
      {row && (
        <One key={row.code} r={row} d={row.mine ? d : null} now={now} event={row.event} sent={(row.mine && d ? d.guests : past).sent[row.code]} onClose={() => setOpen("")} onUndo={() => undo([row])}
          onSend={() => note(row, sentText(row), { sent: { [row.code]: T.indiaNow() } })} onSave={(x) => note(row, changedText(row.code, x.name), { edits: { [row.code]: x } })}>
          {row.kind === "offline" && <Link className={tix.link} href="/events/build?step=offline&tab=bookings">Payment</Link>}
          {pageOf(row) && <Link className={tix.link} href={pageOf(row)}>Go to event</Link>}
          {customer && <Link className={tix.link} href={`/customers/${customer}`}>Go to customer</Link>}
        </One>
      )}
    </div>
  );
}

/** When people booked. Pressing a bar shows only its bookings. */
function When({ f, bars, look }: { f: O.Find; bars: ReturnType<typeof O.barsOf>; look: (part: Partial<O.Find>) => void }) {
  const [over, setOver] = useState<number | null>(null);
  const top = Math.max(1, ...bars.map((x) => x.n));
  const name = (x: O.Span) => (f.days ? when(x) : dateParts(`${x.from}T00:00`).month);
  const at = over ?? bars.findIndex((x) => x.from === f.span?.from);
  const on = bars[at];
  return (
    <div className={styles.when}>
      <header>
        <div><h2>When they booked</h2><p>{on ? `${name(on)}: ${on.n} ${on.n === 1 ? "booking" : "bookings"}` : "Press a bar to see only those"}</p></div>
        <div className={site.tools}><select aria-label="Booked" value={f.days} onChange={(e) => look({ days: e.target.value, span: undefined })}>{DAYS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></div>
      </header>
      <div className={styles.bars} data-one={f.span ? "" : undefined} onPointerLeave={() => setOver(null)}>
        {bars.map((x, i) => {
          const mine = x.from === f.span?.from;
          return <button key={x.from} type="button" disabled={!x.n && !mine} aria-pressed={mine} aria-label={`${name(x)}: ${x.n} ${x.n === 1 ? "booking" : "bookings"}`} onPointerEnter={() => setOver(i)} onFocus={() => setOver(i)} onBlur={() => setOver(null)} onClick={() => look({ span: mine ? undefined : { from: x.from, to: x.to } })}><i style={{ height: `${(x.n / top) * 100}%` }} /></button>;
        })}
      </div>
      <p className={styles.ends}><span>{name(bars[0])}</span>{bars.length > 1 && <span>{name(bars.at(-1)!)}</span>}</p>
    </div>
  );
}
