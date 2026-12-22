"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import admin from "@tavaro/ui/admin.module.css";
import { sure } from "@tavaro/ui/sure";
import * as A from "@/lib/allreports";
import { downloadCsv } from "@/lib/csv";
import { dateParts } from "@/lib/events";
import { newId } from "@/lib/guests";
import * as O from "@/lib/orders";
import * as R from "@/lib/reports";
import { slug } from "@/lib/sales";
import * as T from "@/lib/tickets";
import { Columns } from "./EventDashboard";
import { Problem, Said } from "./GuestPages";
import { Paged } from "./Pages";
import { Analysis, BY, Dates, Sheet } from "./Reports";
import { Area, Icon, Select } from "./TicketsStep";
import { useKept, useStored } from "./useKept";
import b from "./builder.module.css";
import ev from "./event.module.css";
import opt from "./options.module.css";
import styles from "./reports.module.css";
import site from "./site.module.css";
import tix from "./tickets.module.css";

const TABS = [["reports", "Reports"], ["analytics", "Analytics"], ["scheduled", "Scheduled"]] as const;
const GROUPS: { title: string; text: string; ids: A.AllId[] }[] = [
  { title: "Sales", text: "What you sold and how people paid. This includes cash and other money paid to you directly, so it can be more than your payouts in Finance.", ids: ["orders", "events", "channels", "tickets", "places"] },
  { title: "Guests", text: "Who is coming, what they told you and who turned up.", ids: ["guests", "addons", "answers", "arrivals"] },
];
const LAST: R.Range = { ...R.ALL_TIME, days: "30" };
const CHARTS: [R.By, string][] = [BY[0], ["event", "Event"], ...BY.slice(1)];
type Shared = { events: [string, string][]; now: string };

/** The same reports as an event has, over all of them. */
export function AllReports() {
  const query = useSearchParams();
  const [kept] = useKept();
  const [list, setList] = useStored(A.loadSchedules, A.saveSchedules);
  const [form, setForm] = useState<A.ScheduleForm | null>(null);
  const [said, setSaid] = useState("");
  const go = (to: string) => { window.history.pushState(null, "", to || "/reports"); setSaid(""); window.scrollTo({ top: 0 }); };

  if (!kept || !list) return <Top />;
  const { d, past, now } = kept;
  const all = O.allBookings(d, past, now);
  const shared: Shared = { events: O.eventsIn(all), now };
  const save = (x: A.Schedule) => {
    setList(list.some((y) => y.id === x.id) ? list.map((y) => (y.id === x.id ? x : y)) : [...list, x]);
    setForm(null);
    if (query.get("tab") !== "scheduled") go("?tab=scheduled");
    setSaid(`${A.ALL[x.report].title} saved. This is a trial, so no email goes out yet.`);
  };
  const dialog = form && <Plan key={form.id || "new"} start={form} events={shared.events} onSave={save} onClose={() => setForm(null)} />;

  const id = query.get("report") ?? "";
  if (A.isAll(id)) return <>
    <One key={id} id={id} {...shared} run={(range, event) => A.reportAll(id, d, all, now, range, event)} onSchedule={(event) => setForm(A.newSchedule(id, event))} />
    {dialog}
  </>;

  const tab = TABS.find(([v]) => v === query.get("tab"))?.[0] ?? "reports";
  const tabs = <div className={tix.tabs} role="group" aria-label="Reports">{TABS.map(([v, t]) => <button key={v} type="button" aria-pressed={tab === v} onClick={() => go(v === "reports" ? "" : `?tab=${v}`)}>{t}</button>)}</div>;
  if (tab === "analytics") return (
    <Analysis file="analytics.csv" by={CHARTS} rows={all} only={(event) => all.filter((r) => !event || O.eventKey(r) === event)} now={now} pick={{ label: "Event", all: "All events", options: shared.events }} first="sales"
      note={d?.options.tax.on && d.options.tax.mode === "add" ? " Online sales are shown before GST." : ""} top={(button) => <div><Top>{button}</Top>{tabs}</div>} />
  );
  return (
    <div className={site.page}>
      <Top>{tab === "scheduled" && list.length > 0 && <button type="button" className="btn outline sm" onClick={() => { setSaid(""); setForm(A.newSchedule()); }}>Schedule another</button>}</Top>
      {tabs}
      <div className={styles.told}><Said text={said} /></div>
      {tab === "reports" ? <>
        <Story rows={all} now={now} />
        {GROUPS.map((g) => (
          <section key={g.title} className={styles.group}>
            <header><h2>{g.title}</h2><p>{g.text}</p></header>
            <ul>{g.ids.map((x) => {
              const a = A.answerOf(x, A.reportAll(x, d, all, now, R.ALL_TIME, ""));
              return <li key={x}><div><h3><Link href={`/reports?report=${x}`}>{A.ALL[x].title}</Link></h3><p>{A.ALL[x].text}</p></div>{a ? <Says a={a} /> : <p className={styles.none}>{A.ALL[x].empty}</p>}</li>;
            })}</ul>
          </section>
        ))}
      </> : <Scheduled {...shared} list={list} onNew={() => { setSaid(""); setForm(A.newSchedule()); }} onEdit={(x) => { setSaid(""); setForm({ ...x, to: x.to.join("\n") }); }}
          onPause={(x) => { setList(list.map((y) => (y.id === x.id ? { ...x, paused: !x.paused } : y))); setSaid(`${A.ALL[x.report].title} is ${x.paused ? "on again" : "paused"}.`); }}
          onRemove={async (x) => { if (await sure(`Stop sending "${A.ALL[x.report].title}" and remove it?`, "Remove", true)) { setList(list.filter((y) => y.id !== x.id)); setSaid(`${A.ALL[x.report].title} removed.`); } }} />}
      {dialog}
    </div>
  );
}

const Top = ({ children }: { children?: React.ReactNode }) => <div className={admin.head}><h1 className="display-3">Reports<span className={admin.sample}>Sample data</span></h1>{children}</div>;

/** The last 30 days written out, with the same days as a chart. */
function Story({ rows, now }: { rows: O.Entry[]; now: string }) {
  const { groups, total, before } = R.analyse(rows, now, LAST, "when", "");
  const best = R.analyse(rows, now, LAST, "event", "").groups.filter((g) => g.sales > 0).sort((a, b) => b.sales - a.sales);
  const by = before ? R.change(total.sales, before.sales) : null;
  return (
    <div className={`${ev.house} ${styles.story}`}>
      <section>
        <h2>The last 30 days</h2>
        {total.bookings ? <p>{total.bookings} {total.bookings === 1 ? "booking" : "bookings"} came in, for {total.people} {total.people === 1 ? "person" : "people"}. You sold {T.rupees(total.sales)}{by !== null && (by === 0 ? ", the same as in the 30 days before" : `, ${Math.abs(by)}% ${by > 0 ? "more" : "less"} than in the 30 days before`)}.{best.length > 1 && ` ${best[0].label} sold the most.`}</p>
          : <p>Nobody booked. Share your event page to bring people in.</p>}
      </section>
      <section>
        <header><h2>Sales each day</h2><Link className={tix.link} href="/reports?tab=analytics">Explore</Link></header>
        <Columns bars={groups.map((g) => ({ from: g.from!, to: g.to!, n: g.sales }))} show={T.rupees} label={`${T.rupees(total.sales)} in the last 30 days`} />
      </section>
    </div>
  );
}

/** A report's answer, with a bar cut into its shares. */
function Says({ a }: { a: A.Answer }) {
  const shares = a.shares.filter(([, n]) => n > 0);
  const some = shares.length === 4 ? 4 : 3; // never "1 more" where that one fits
  const show = (n: number) => (a.money ? T.rupees(n) : n.toLocaleString("en-IN"));
  return (
    <div className={styles.says}>
      <strong>{a.say}</strong>
      {shares.length > 1 && <>
        <div className={styles.split} aria-hidden="true">{shares.map(([k, n]) => <i key={k} style={{ flexGrow: n }} />)}</div>
        <ul>{shares.slice(0, some).map(([k, n]) => <li key={k}>{k} <b>{show(n)}</b></li>)}{shares.length > some && <li>{shares.length - some} more</li>}</ul>
      </>}
    </div>
  );
}

/* ---------- One report ---------- */

function One({ id, events, run, onSchedule }: Shared & { id: A.AllId; run: (range: R.Range, event: string) => R.Report; onSchedule: (event: string) => void }) {
  const [range, setRange] = useState(R.ALL_TIME);
  const [event, setEvent] = useState("");
  const info = A.ALL[id];
  const problem = info.dates ? R.rangeProblem(range) : "";
  const r = run(range, event);
  const none = !r.rows.length || !!problem;
  const answer = none ? null : A.answerOf(id, r);
  const hidden = r.cols.filter((c) => c.file).map((c) => c.head.replace(", ₹", ""));
  const name = events.find(([k]) => k === event)?.[1] ?? "All events";
  return (
    <div className={site.page}>
      <Link href="/reports" className={`${b.back} no-print`}>← All reports</Link>
      <div className={`${admin.head} ${styles.title} no-print`}>
        <div><h1 className="display-3">{info.title}<span className={admin.sample}>Sample data</span></h1><p>{info.text}</p></div>
        <span className={tix.actions}>
          <button type="button" className="btn outline sm" onClick={() => onSchedule(event)}>Schedule</button>
          <button type="button" className="btn outline sm" disabled={none} onClick={() => window.print()}>Print</button>
          <button type="button" className="btn solid sm" disabled={none} onClick={() => downloadCsv(`${slug(`${name} ${info.title}`)}.csv`, R.toFile(r))}>Download</button>
        </span>
      </div>
      <div className={`${site.tools} ${styles.line} no-print`}>
        <select aria-label="Event" value={event} onChange={(e) => setEvent(e.target.value)}><option value="">All events</option>{events.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
        {info.dates && <Dates range={range} set={setRange} />}
      </div>
      {answer && <div className={`${ev.house} ${styles.lead} no-print`}><Says a={answer} /></div>}
      <Problem text={problem} />
      {!problem && (r.rows.length ? <Sheet title={`${name}: ${info.title}`} r={r} /> : <p className={opt.empty}>{info.empty}</p>)}
      <div className={`${styles.notes} no-print`}>
        {info.note && <p>{info.note}</p>}
        {!none && id === "orders" && <p>The last row adds up bookings that are paid. Unpaid and refunded ones are listed but not counted.</p>}
        {!none && hidden.length > 0 && <p>The download also has {hidden.length === 1 ? "this column" : "these columns"}: {hidden.join(", ")}.</p>}
      </div>
    </div>
  );
}

/* ---------- Scheduled reports ---------- */

const eventName = (key: string, events: Shared["events"]) => (key ? events.find(([k]) => k === key)?.[1] ?? "An event that isn't published" : "All events");

function Scheduled({ list, events, now, onNew, onEdit, onPause, onRemove }: Shared & { list: A.Schedule[]; onNew: () => void; onEdit: (x: A.Schedule) => void; onPause: (x: A.Schedule) => void; onRemove: (x: A.Schedule) => void }) {
  if (!list.length) return <section className={tix.blank}><h2>No scheduled reports</h2><p>Have a report emailed to you or your team every day, week or month.</p><button type="button" className="btn solid sm" onClick={onNew}>Schedule a report</button></section>;
  return (
    <>
      <section className={`${site.night} ${styles.plans}`} aria-label="Scheduled reports"><Paged>{list.map((x) => {
        const next = dateParts(A.nextSend(x, now));
        return (
          <li key={x.id} data-off={x.paused ? "" : undefined}>
            <div className={styles.day}>{x.paused ? <p>Paused</p> : <><strong>{next.day}</strong><p>{next.month.slice(0, 3)}, 8 am</p></>}</div>
            <div><h3>{A.ALL[x.report].title}</h3><p>{eventName(x.event, events)}</p></div>
            <div><strong>{A.EVERY[x.every]}{x.every === "week" && `, on ${A.WEEKDAYS[Number(x.weekday) - 1]}`}</strong>{x.to.map((e) => <p key={e}>{e}</p>)}</div>
            <div className={styles.acts}>{([["Edit", onEdit], [x.paused ? "Turn on" : "Pause", onPause], ["Remove", onRemove]] as const).map(([t, act]) => <button key={t} type="button" className={tix.link} aria-label={`${t} ${A.ALL[x.report].title}, ${eventName(x.event, events)}`} onClick={() => act(x)}>{t}</button>)}</div>
          </li>
        );
      })}</Paged></section>
      <div className={styles.notes}><p>This is a trial, so nothing is emailed yet. Reports will go out at 8 am India time.</p></div>
    </>
  );
}

function Plan({ start, events, onSave, onClose }: { start: A.ScheduleForm; events: Shared["events"]; onSave: (x: A.Schedule) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [f, setF] = useState(start);
  const [tried, setTried] = useState(false);
  useEffect(() => { ref.current?.showModal(); }, []);
  const set = (part: Partial<A.ScheduleForm>) => setF({ ...f, ...part });
  const bad = A.checkTo(f.to);
  const options = f.event && !events.some(([k]) => k === f.event) ? [...events, [f.event, eventName(f.event, events)] as [string, string]] : events;
  return (
    <dialog ref={ref} className={tix.side} onClose={onClose} aria-labelledby="plan-title">
      <form noValidate onSubmit={(e) => { e.preventDefault(); setTried(true); if (!bad) onSave({ ...f, id: f.id || newId(), to: A.readTo(f.to) }); }}>
        <header><h2 id="plan-title">{f.id ? "Edit scheduled report" : "Schedule a report"}</h2><button type="button" className={tix.close} aria-label="Close" onClick={() => ref.current?.close()}><Icon of="close" /></button></header>
        <div className={tix.fields}>
          <Select label="Report" value={f.report} set={(v) => set({ report: v as A.AllId })} options={Object.entries(A.ALL).map(([id, x]) => [id, x.title])} />
          <Select label="Event" value={f.event} set={(event) => set({ event })} options={[["", "All events"], ...options]} />
          <Select label="How often" value={f.every} set={(v) => set({ every: v as A.Every })} options={Object.entries(A.EVERY)} />
          {f.every === "week" && <Select label="Day" value={f.weekday} set={(weekday) => set({ weekday })} options={A.WEEKDAYS.map((x, i) => [String(i + 1), x])} />}
          <p className={opt.note}>Sent at 8 am India time. {A.ALL[f.report].dates ? `Each one covers ${A.COVERS[f.every]}.` : "Each one shows how things stand that morning."}</p>
          <div><Area label="Send to" value={f.to} max={1000} set={(to) => set({ to })} placeholder="name@example.com" />{tried && bad && <p className={opt.warn}>{bad}</p>}</div>
          <p className={opt.note}>Put one email on each line. Reports can include guests&apos; names, emails and phone numbers, so only send them to people who should see those.</p>
        </div>
        <footer><p role="alert">{tried && bad ? "Fix the emails to save." : ""}</p><button type="button" className="btn outline sm" onClick={() => ref.current?.close()}>Cancel</button><button type="submit" className="btn solid sm">Save</button></footer>
      </form>
    </dialog>
  );
}
