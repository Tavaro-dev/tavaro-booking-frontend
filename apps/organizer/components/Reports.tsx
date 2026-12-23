"use client";

import Link from "next/link";
import { useState } from "react";
import admin from "@tavaro/ui/admin.module.css";
import { downloadCsv } from "@/lib/csv";
import * as G from "@/lib/guests";
import * as P from "@/lib/publish";
import * as R from "@/lib/reports";
import { repeats } from "@/lib/dates";
import * as T from "@/lib/tickets";
import { Columns, when } from "./EventDashboard";
import { fileName, Head, NotLive, Problem, Sample, type Page } from "./GuestPages";
import { usePages } from "./Pages";
import b from "./builder.module.css";
import dash from "./dashboard.module.css";
import ev from "./event.module.css";
import guests from "./guests.module.css";
import opt from "./options.module.css";
import site from "./site.module.css";
import tix from "./tickets.module.css";
import styles from "./reports.module.css";

export function Reports({ tab, ...page }: Page & { tab: string }) {
  const [now] = useState(T.indiaNow);
  if (P.stateOf(page.d.pub, now) === "draft") return <NotLive title={tab === "analytics" ? "Analytics" : "Event reports"} text="Reports fill up once it is published and people start booking." onGo={page.onGo} />;
  return tab === "analytics" ? <Analytics now={now} {...page} /> : R.isReport(tab) ? <One key={tab} id={tab} now={now} {...page} /> : <All {...page} />;
}

const num = (n: number) => n.toLocaleString("en-IN");
const Back = ({ onGo }: Pick<Page, "onGo">) => <button type="button" className={`${tix.link} ${styles.back} no-print`} onClick={() => onGo("reports")}>← Event reports</button>;

/* ---------- The list of reports ---------- */

type Card = { title: string; text: string; step: P.Step; tab: string };
const card = (id: R.Id): Card => ({ ...R.REPORTS[id], step: "reports", tab: id });
const GROUPS: { title: string; text: string; cards: Card[] }[] = [
  { title: "Sales", text: "What you sold and how people paid. This includes cash and other money paid to you directly, so it can be more than your Tavaro payouts.", cards: [card("orders"), card("channels"), card("tickets"), card("places")] },
  { title: "Guests", text: "Who is coming, what they told you and who turned up.", cards: [
    { title: "Attendee list", text: "Everyone coming, with their contact details.", step: "guests", tab: "attendees" },
    card("addons"),
    { title: "Order form answers", text: "What guests answered to your own questions.", step: "form", tab: "answers" },
    card("arrivals"),
  ] },
];

const All = ({ d, onChange, onGo }: Page) => (
  <div className={b.main}>
    <Head title="Event reports" text="Open a report to read it, print it or download it as a spreadsheet." />
    <Sample d={d} onChange={onChange} />
    {GROUPS.map((g) => (
      <section key={g.title} className={dash.block}>
        <div><h2>{g.title}</h2><p className={b.note}>{g.text}</p></div>
        <ul className={styles.cards}>{g.cards.map((c) => <li key={c.title}><button type="button" onClick={() => onGo(c.step, c.tab)}><strong>{c.title}</strong><span>{c.text}</span></button></li>)}</ul>
      </section>
    ))}
    <p><Link className={tix.link} href="/reports">Reports for all your events</Link></p>
  </div>
);

/* ---------- One report ---------- */

/** Goes inside `site.tools`. */
export function Dates({ range, set, label = "Booked" }: { label?: string; range: R.Range; set: (r: R.Range) => void }) {
  return (
    <>
      <select aria-label={label} value={range.days} onChange={(e) => set({ ...range, days: e.target.value as R.Range["days"] })}>{R.RANGES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
      {range.days === "custom" && <span className={styles.dates}>{(["from", "to"] as const).map((k) => <label key={k}>{k === "from" ? "From" : "To"}<input type="date" value={range[k]} onChange={(e) => set({ ...range, [k]: e.target.value })} /></label>)}</span>}
    </>
  );
}

/** A report as a table. It prints on its own, with its title. */
export function Sheet({ title, r }: { title: string; r: R.Report }) {
  const { from, to, pager } = usePages().cut(r.rows.length);
  const cols = r.cols.map((c, i) => ({ ...c, i })).filter((c) => !c.file);
  const show = (v: string | number, as?: R.Col["as"]) => (v === "" ? "" : as === "money" ? T.rupees(Number(v)) : as === "num" ? num(Number(v)) : as === "time" ? T.showTime(String(v)) : v);
  const right = (as?: R.Col["as"]) => (as === "money" || as === "num" ? admin.num : as === "time" ? styles.time : undefined);
  const cell = (c: R.Col) => (c.head === "Booking" ? styles.code : right(c.as));
  return (
    <section className={guests.sheet} data-rows="">
      <h2 className="paper-only">{title}</h2>
      <div className={`${styles.wide} ${styles.sheet}`} tabIndex={0} role="region" aria-label={title}><table className={`${admin.table} ${admin.stack}`}>
        <thead><tr>{cols.map((c) => <th key={c.head} className={right(c.as)}>{c.head.replace(", ₹", "")}</th>)}</tr></thead>
        <tbody>
          {r.rows.map((row, n) => <tr key={n} data-other={n < from || n >= to ? "" : undefined}>{cols.map((c, k) => <td key={c.head} data-label={k ? c.head.replace(", ₹", "") : undefined} className={cell(c)}><span>{show(row[c.i], c.as) || (k ? "None" : "")}</span></td>)}</tr>)}
          {r.foot && <tr className={styles.foot}>{cols.map((c, k) => { const v = show(r.foot![c.i], c.as); return <td key={c.head} data-label={k ? c.head.replace(", ₹", "") : undefined} data-blank={v === "" ? "" : undefined} className={right(c.as)}><span>{v}</span></td>; })}</tr>}
        </tbody>
      </table></div>
      {pager}
    </section>
  );
}

function One({ id, d, now, onChange, onGo }: Page & { id: R.Id; now: string }) {
  const [range, setRange] = useState(R.ALL_TIME);
  const info = R.REPORTS[id];
  const problem = info.dates ? R.rangeProblem(range) : "";
  const r = R.report(id, d, now, range);
  const tax = d.options.tax.on;
  return (
    <div className={b.main}>
      <Back onGo={onGo} />
      <Head title={info.title} text={info.text} />
      <Sample d={d} onChange={onChange} />
      <div className={`${site.tools} ${styles.line} no-print`}>
        {info.dates && <Dates range={range} set={setRange} />}
        <span className={tix.actions}>
          <button type="button" className="btn outline sm" disabled={!r.rows.length || !!problem} onClick={() => window.print()}>Print</button>
          <button type="button" className="btn solid sm" disabled={!r.rows.length || !!problem} onClick={() => downloadCsv(fileName(d, id), R.toFile(r))}>Download</button>
        </span>
      </div>
      <Problem text={problem} />
      {problem ? null : r.rows.length ? (
        <Sheet title={`${d.title.trim() || "Untitled event"}: ${info.title}`} r={r} />
      ) : <p className={opt.empty}>{info.empty}</p>}
      {id === "orders" && r.rows.length > 0 && <p className={b.note}>The last row adds up bookings that are paid. Unpaid and refunded ones are listed but not counted. The download also has each guest&apos;s email, phone number and how they paid.</p>}
      {id === "addons" && r.rows.length > 0 && <p className={b.note}>Guests&apos; emails and phone numbers are in the download.</p>}
      {id === "places" && r.rows.length > 0 && <p className={b.note}>&ldquo;Left&rdquo; is what you can still sell. It can be lower than the other numbers suggest when a section or the whole event is nearly full. Unpaid bookings count as booked while their place is held. {num(T.capacity(d.setup))} people fit in {repeats(d) && d.dates.length > 1 ? "on each date" : "all"}.</p>}
      {tax && (id === "orders" || id === "tickets") && <p className={b.note}>GST is worked out on tickets from your tax settings. It isn&apos;t worked out on add-ons, or on guests you added yourself. Check with your accountant before you file.</p>}
    </div>
  );
}

/* ---------- Analytics ---------- */

const MEASURES: [R.Measure, string][] = [["people", "People"], ["tickets", "Tickets"], ["bookings", "Bookings"], ["sales", "Sales"]];
export const BY: [R.By, string][] = [["when", "Date booked"], ["ticket", "Ticket"], ["city", "City"], ["pay", "How they paid"], ["weekday", "Day of the week"]];
const UNIT: Partial<Record<R.Measure, [string, string]>> = { people: ["person", "people"], tickets: ["ticket", "tickets"], bookings: ["booking", "bookings"] };

function Analytics({ d, now, onChange, onGo }: Page & { now: string }) {
  return (
    <Analysis file={fileName(d, "analytics")} by={BY} rows={G.bookings(d, now)} now={now} pick={{ label: "Ticket", all: "All tickets", options: d.setup.tickets.map((t) => [t.id, t.name]) }}
      note={d.options.tax.on && d.options.tax.mode === "add" ? " Online sales are shown before GST." : ""}
      top={(button) => <><Back onGo={onGo} /><Head title="Analytics" text="See when people book, where they come from and what sells.">{button}</Head><Sample d={d} onChange={onChange} /></>} />
  );
}

type Rows = Parameters<typeof R.analyse>[0];
/** The charts. `pick` chooses one ticket, or one event when `only` narrows the rows to it. */
export function Analysis({ rows: every, now, by: BY, pick, only, note, file, first = "people", top: heading }: { rows: Rows; now: string; by: [R.By, string][]; pick: { label: string; all: string; options: [string, string][] }; only?: (picked: string) => Rows; note: string; file: string; first?: R.Measure; top: (button: React.ReactNode) => React.ReactNode }) {
  const [what, setWhat] = useState<R.Measure>(first);
  const [by, setBy] = useState<R.By>("when");
  const [ticket, setTicket] = useState("");
  const [range, setRange] = useState<R.Range>({ ...R.ALL_TIME, days: "30" });
  const problem = R.rangeProblem(range);
  const { groups, total, before } = R.analyse(only ? only(ticket) : every, now, range, by, only ? "" : ticket);
  const show = (m: R.Measure, n: number) => (m === "sales" ? T.rupees(n) : num(n));
  const name = (g: R.Group) => (g.from && g.to ? when({ from: g.from, to: g.to }) : g.label);
  const list = by === "when" || by === "weekday" ? groups : groups.filter((g) => g[what] > 0).sort((x, y) => y[what] - x[what]);
  const top = Math.max(1, ...groups.map((g) => g[what]));
  const byName = BY.find(([v]) => v === by)![1];
  const rows = by === "when" ? [...groups].reverse() : by === "weekday" ? groups : [...groups].sort((x, y) => y[what] - x[what]);
  const table = (
    <table className={`${admin.table} ${styles.sums}`}>
      <thead><tr><th>{byName}</th>{MEASURES.map(([m, t]) => <th key={m} className={admin.num}>{t}</th>)}</tr></thead>
      <tbody>{rows.map((g) => <tr key={name(g)}><td>{name(g)}</td>{MEASURES.map(([m]) => <td key={m} className={admin.num}>{show(m, g[m])}</td>)}</tr>)}
        <tr className={styles.foot}><td>Total</td>{MEASURES.map(([m]) => <td key={m} className={admin.num}>{show(m, total[m])}</td>)}</tr></tbody>
    </table>
  );
  const save = () => downloadCsv(file, [[byName, "People", "Tickets", "Bookings", "Sales, INR"], ...rows.map((g) => [name(g), ...MEASURES.map(([m]) => g[m])]), ["Total", ...MEASURES.map(([m]) => total[m])]]);
  return (
    <div className={b.main}>
      {heading(<button type="button" className="btn outline sm" disabled={!!problem || !total.bookings} onClick={save}>Download</button>)}
      <section className={`${ev.house} ${styles.board}`}>
        <div className={styles.measures} role="group" aria-label="What to show">{MEASURES.map(([m, t]) => {
          const by = before ? R.change(total[m], before[m]) : null;
          return <button key={m} type="button" aria-pressed={what === m} onClick={() => setWhat(m)}><span>{t}</span><strong>{problem ? "" : show(m, total[m])}</strong>{before && !problem && <small>{by === null ? "None in the time before" : by === 0 ? "Same as the time before" : `${Math.abs(by)}% ${by > 0 ? "more" : "less"} than the time before`}</small>}</button>;
        })}</div>
        <header>
          <h2>{MEASURES.find(([m]) => m === what)![1]} by {byName[0].toLowerCase() + byName.slice(1)}</h2>
          <div className={site.tools}>
            <select aria-label="Group by" value={by} onChange={(e) => setBy(e.target.value as R.By)}>{BY.map(([v, t]) => <option key={v} value={v}>By {t[0].toLowerCase() + t.slice(1)}</option>)}</select>
            <select aria-label={pick.label} value={ticket} onChange={(e) => setTicket(e.target.value)}><option value="">{pick.all}</option>{pick.options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
            <Dates range={range} set={setRange} />
          </div>
        </header>
        <Problem text={problem} />
        {problem ? null : total.bookings ? (
          <div className={styles.view}>
            {by === "when" ? <Columns key={`${range.days}${range.from}${range.to}${ticket}`} bars={groups.map((g) => ({ from: g.from!, to: g.to!, n: g[what] }))} show={(n) => show(what, n)} unit={UNIT[what]} label={`${show(what, total[what])} in total. The table below has every number.`} />
              : <ul className={styles.bars}>{list.map((g) => <li key={g.label}><span>{g.label}</span><i><b style={{ width: `${(g[what] / top) * 100}%` }} /></i><strong>{show(what, g[what])}</strong></li>)}</ul>}
            <details key={by} className={dash.table}><summary>All the numbers</summary><div className={styles.wide} tabIndex={0} role="region" aria-label="All the numbers">{table}</div></details>
          </div>
        ) : <section className={tix.blank}><h2>No bookings in this time</h2><p>Try a longer time, or {pick.all.toLowerCase()}.</p>{(range.days || ticket) && <button type="button" className="btn outline sm" onClick={() => { setRange(R.ALL_TIME); setTicket(""); }}>Show all bookings</button>}</section>}
      </section>
      {!problem && <p className={b.note}>Refunded and cancelled bookings are left out. Unpaid ones count as people, but not as sales.{note}{by === "city" && " The city comes from each guest's profile."}</p>}
    </div>
  );
}
