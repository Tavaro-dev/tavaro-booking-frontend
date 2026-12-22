"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import admin from "@tavaro/ui/admin.module.css";
import { downloadCsv } from "@/lib/csv";
import { dateParts } from "@/lib/events";
import * as F from "@/lib/finance";
import { daysTo } from "@/lib/home";
import * as R from "@/lib/reports";
import * as T from "@/lib/tickets";
import { Problem, what } from "./GuestPages";
import { usePages } from "./Pages";
import { NotConnected } from "./Payments";
import { Dates } from "./Reports";
import { useKept } from "./useKept";
import b from "./builder.module.css";
import ev from "./event.module.css";
import guests from "./guests.module.css";
import opt from "./options.module.css";
import site from "./site.module.css";
import tix from "./tickets.module.css";
import styles from "./finance.module.css";

const START: F.Find = { event: "", status: "", range: R.ALL_TIME, sort: "new" };
const SORTS: [F.Find["sort"], string][] = [["new", "Latest first"], ["old", "Earliest first"], ["most", "Highest amount"]];

const signed = (n: number) => (n < 0 ? `−${T.rupees(-n)}` : T.rupees(n));
const day = (at: string) => T.showTime(`${at.slice(0, 10)}T00:00`).split(",")[0];
const parts = (at: string) => dateParts(`${at.slice(0, 10)}T00:00`);
const bookings = (n: number) => `${n} ${n === 1 ? "booking" : "bookings"}`;
/** "tomorrow" or "in 2 days" for money on its way. */
const inDays = (date: string, now: string) => { const n = daysTo(date, now); return n === 1 ? "tomorrow" : `in ${n} days`; };

/** Money from every event as it reaches the bank: one payout for each day Razorpay sends money. */
export function Finance({ isAdmin }: { isAdmin: boolean }) {
  const query = useSearchParams();
  const [kept] = useKept();
  const [f, setF] = useState(START);
  const { cut, first } = usePages();

  if (!kept) return <Top />;
  const { d, past, now } = kept;
  const all = F.finance(d, past, now);
  const opened = all.payouts.find((p) => p.date === query.get("payout"));
  if (opened) return <Statement p={opened} now={now} rows={F.statementFile(opened, d)} />;

  const refunds = query.get("tab") === "refunds";
  const show = (v: "" | F.Status | "refunds") => { window.history.replaceState(null, "", v === "refunds" ? "?tab=refunds" : "/finance"); if (v !== "refunds") setF({ ...f, status: v }); first(); };
  const problem = R.rangeProblem(f.range);
  const count = (status: F.Find["status"]) => (problem ? 0 : F.findPayouts(all.payouts, { ...f, status }, now).length);
  const found = problem ? [] : F.findPayouts(all.payouts, f, now);
  const look = (part: Partial<F.Find>) => { setF({ ...f, ...part }); first(); };
  const file = () => downloadCsv("payouts.csv", [["Payout date", "Status", "Events", "Bookings", "Tickets (INR)", "Add-ons (INR)", "GST (INR)", "Razorpay fees (INR)", "Refunds (INR)", "Payout (INR)"],
    ...found.map((p) => [p.date, F.STATUS[p.status], F.eventsOf(p), p.rows.length, p.tickets, p.addons, p.gst, -p.fees, -p.refunds.reduce((n, c) => n + c.amount, 0), p.amount])]);

  const coming = all.payouts.filter((p) => p.status === "way" && p.amount > 0);
  const next = coming[0] ?? all.payouts.filter((p) => p.status === "paid" && p.amount > 0).at(-1);
  const after = coming.slice(1).reduce((n, p) => n + p.amount, 0);
  const { from, to, pager } = cut(refunds ? all.refunds.length : found.length);
  const shown = found.slice(from, to);
  const months = f.sort === "most" ? [["", shown] as const] : [...Map.groupBy(shown, (p) => p.date.slice(0, 7))]; // by amount, the months are mixed up

  return (
    <div className={site.page}>
      <Top>{!refunds && <button type="button" className="btn outline sm" disabled={!found.length} onClick={file}>Download</button>}</Top>
      <div className={styles.alert}><NotConnected admin={isAdmin} /></div>

      {next && (
        <div className={`${ev.house} ${styles.desk}`}>
          <Cheque p={next} title={<h2>{next.status === "way" ? `Your next payout arrives ${inDays(next.date, now)}` : "Your last payout has arrived"}</h2>}>
            {after > 0 && <p>Then {T.rupees(after)} more by {parts(coming.at(-1)!.date).day} {parts(coming.at(-1)!.date).month.split(" ")[0]}</p>}
            <Link href={`/finance?payout=${next.date}`}>See what it is made of</Link>
          </Cheque>
          <section className={styles.where}>
            <h2>Where guests&apos; money went</h2>
            <p>{T.rupees(all.taken)} paid online</p>
            <Split parts={[["bank", "In your bank", all.paid], ["way", "On its way to you", all.coming], ["back", "Refunded to guests", all.refunded - all.waiting], ["fees", "Razorpay fees, with GST", all.fees]]} />
            {all.waiting > 0 && <p>{T.rupees(all.waiting)} more in refunds comes off your next payout.</p>}
          </section>
        </div>
      )}

      <div className={site.bar} data-rows="">
        <div className={`${tix.tabs} ${site.tabs}`} role="group" aria-label="Show">
          {([["", "All payouts", count("")], ["way", "On its way", count("way")], ["paid", "Paid", count("paid")], ["refunds", "Refunds", all.refunds.length]] as const)
            .map(([v, label, n]) => <button key={v} type="button" aria-pressed={refunds ? v === "refunds" : f.status === v} onClick={() => show(v)}>{label} <span>{n}</span></button>)}
        </div>
        {!refunds && <div className={`${site.tools} ${styles.tools}`}>
          <select aria-label="Event" value={f.event} onChange={(e) => look({ event: e.target.value })}><option value="">All events</option>{all.events.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
          <Dates label="Payout date" range={f.range} set={(range) => look({ range })} />
          <select aria-label="Order" value={f.sort} onChange={(e) => look({ sort: e.target.value as F.Find["sort"] })}>{SORTS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
        </div>}
      </div>

      {!refunds && <>
        <Problem text={problem} />
        {months.map(([month, list]) => {
          const whole = found.filter((p) => p.date.startsWith(month)); // a month can run over two pages
          return list.length > 0 && (
          <section key={month} className={`${site.night} ${styles.month}`} aria-label={month ? parts(`${month}-01`).month : "Payouts"}>
            {month && <header><h2>{parts(`${month}-01`).month}</h2><p>{whole.length} {whole.length === 1 ? "payout" : "payouts"}, <strong>{T.rupees(whole.reduce((n, p) => n + p.amount, 0))}</strong></p></header>}
            <ul>{list.map((p) => (
              <li key={p.date} data-way={p.status === "way" ? "" : undefined}>
                <Day at={p.date} month={!month} />
                <div className={styles.from}><h3><Link href={`/finance?payout=${p.date}`} aria-label={`Payout of ${day(p.date)}`}>{F.eventsOf(p)}</Link></h3><p>{bookings(p.rows.length)}</p></div>
                <p className={styles.state}>{p.status === "way" ? `Arrives ${inDays(p.date, now)}` : "In your bank"}</p>
                <div className={styles.sum}><strong>{T.rupees(p.amount)}</strong>{p.refunds.length > 0 && <p>after {p.refunds.length === 1 ? "a refund" : `${p.refunds.length} refunds`}</p>}</div>
              </li>
            ))}</ul>
          </section>
          );
        })}
        {pager}
        {!found.length && !problem && (all.payouts.length ? <section className={tix.blank}><h2>No payout matches that</h2><p>Clear the filters to see them all.</p><button type="button" className="btn outline sm" onClick={() => setF(START)}>Show all payouts</button></section>
          : <section className={tix.blank}><h2>No payouts yet</h2><p>Your first one shows here once a guest has paid online.</p></section>)}
        <p className={`${opt.note} ${styles.how}`}>Razorpay sends each payment to your bank about two working days after the guest pays, often before the event. Bank holidays can add a day. Cash and other money guests paid you directly isn&apos;t listed, because you already have it.</p>
      </>}

      {refunds && (all.refunds.length ? <>
        <section className={`${site.night} ${styles.month}`} aria-label="Refunds"><ul>{all.refunds.slice(from, to).map((c) => (
          <li key={c.code}>
            <Day at={c.at} month />
            <div className={styles.from}><h3><Link href={`/bookings?open=${c.code}`}>{c.name}</Link></h3><p>{c.event}, {c.code}</p></div>
            <div className={styles.state}>{c.from.map((x) => <p key={x.date}>{c.from.length + Number(c.left > 0) > 1 && `${T.rupees(x.amount)} `}{c.from.length + Number(c.left > 0) > 1 ? "came" : "Came"} off the payout of {day(x.date)}</p>)}{c.left > 0 && <p>{T.rupees(c.left)} waits for your next payout</p>}</div>
            <div className={styles.sum}><strong>{signed(-c.amount)}</strong></div>
          </li>
        ))}</ul></section>
        {pager}
        <p className={`${opt.note} ${styles.how}`}>Refunds come off your next payouts, whichever event they are for. Guests usually get the money in 5 to 7 working days. Razorpay doesn&apos;t give back its fee.</p>
      </> : <section className={tix.blank}><h2>No refunds</h2><p>When you refund a guest, it shows here with the payout it comes off.</p><Link className="btn outline sm" href="/bookings">Go to bookings</Link></section>)}
    </div>
  );
}

const Top = ({ children }: { children?: React.ReactNode }) => <div className={admin.head}><h1 className="display-3">Finance<span className={admin.sample}>Sample data</span></h1>{children}</div>;

const Day = ({ at, month }: { at: string; month: boolean }) => { const p = parts(at); return <div className={styles.day}><strong>{p.day}</strong><p>{month ? `${p.month.slice(0, 3)} ${p.month.slice(-4)}` : <>{p.weekday.slice(0, 3)}<span>{p.weekday.slice(3)}</span></>}</p></div>; };

/** One bar cut into its parts, with each part's amount under it. */
function Split({ parts: list }: { parts: [string, string, number][] }) {
  const shown = list.filter(([, , n]) => n > 0);
  return <>
    <div className={styles.split} aria-hidden="true">{shown.map(([k, , n]) => <i key={k} data-of={k} style={{ flexGrow: n }} />)}</div>
    <dl className={styles.key}>{shown.map(([k, label, n]) => <div key={k} data-of={k}><dt>{label}</dt><dd>{T.rupees(n)}</dd></div>)}</dl>
  </>;
}

/** A payout as a cheque: its date in boxes, its amount in words and in figures. */
function Cheque({ p, title, children }: { p: F.Payout; title: React.ReactNode; children?: React.ReactNode }) {
  const [y, m, dd] = p.date.split("-");
  return (
    <section className={styles.cheque}>
      <header>{title}<span className={styles.boxes} role="img" aria-label={day(p.date)}>{[dd, m, y].map((x) => <span key={x + x.length}>{[...x].map((c, i) => <i key={i}>{c}</i>)}</span>)}</span></header>
      <div className={styles.pay}><p>{F.inWords(p.amount)}</p><strong>{T.rupees(p.amount)}</strong></div>
      <div className={styles.foot}><p>From {F.eventsOf(p)}, {bookings(p.rows.length)}</p>{children}</div>
    </section>
  );
}

/** One payout, line by line. It prints as a statement. */
function Statement({ p, now, rows }: { p: F.Payout; now: string; rows: (string | number)[][] }) {
  const { from, to, pager } = usePages().cut(p.rows.length);
  return (
    <div className={`${guests.sheet} ${site.page}`}>
      <Link href="/finance" className={`${b.back} no-print`}>← All payouts</Link>
      <div className={styles.alone}>
        <Cheque p={p} title={<h1>Payout of {day(p.date)}</h1>}><p>{p.status === "way" ? `Arrives ${inDays(p.date, now)}` : "In your bank"}, sent by Razorpay</p><p>Sample data</p></Cheque>
      </div>
      <div className={`${ev.pair} ${styles.made}`}>
        <section>
          <header><h2>What it is made of</h2></header>
          <ul>
            {F.breakdown(p).map(([label, n]) => <li key={label}><div>{label}</div><div>{signed(n)}</div></li>)}
            <li className={styles.total}><div>{p.status === "paid" ? "Paid to you" : "You will get"}</div><div>{T.rupees(p.amount)}</div></li>
          </ul>
          <p className={`${opt.note} no-print`}>Fees use Razorpay&apos;s usual rate of {F.FEE * 100}% plus GST. A fee the guest paid isn&apos;t listed, because it never reaches you.</p>
        </section>
        <section>
          <header><h2>{p.rows.length === 1 ? "The booking" : `The ${p.rows.length} bookings`}</h2></header>
          <ul>{p.rows.map((r, i) => (
            <li key={r.code} className={styles.row} data-other={i < from || i >= to ? "" : undefined}>
              <div><strong><Link href={`/bookings?open=${r.code}`}>{r.name}</Link></strong><p>{what(r)}</p><p>{T.showTime(r.at)}</p></div>
              <div><strong>{T.rupees(r.total)}</strong><p>{r.status === "refunded" ? "Refunded" : r.code}</p></div>
            </li>
          ))}</ul>
          {pager}
        </section>
      </div>
      <div className={`${tix.actions} ${styles.how} no-print`}>
        <button type="button" className="btn solid sm" onClick={() => downloadCsv(`payout-${p.date}.csv`, rows)}>Download</button>
        <button type="button" className="btn outline sm" onClick={() => window.print()}>Print</button>
      </div>
    </div>
  );
}
