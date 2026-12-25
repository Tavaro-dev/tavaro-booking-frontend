"use client";

import Link from "next/link";
import { useState } from "react";
import admin from "@tavaro/ui/admin.module.css";
import { formatInr } from "@tavaro/ui/format";
import { downloadCsv } from "@/lib/csv";
import * as C from "@/lib/customers";
import { showTime } from "@/lib/tickets";
import { usePages } from "./Pages";
import { Months, Year } from "./Year";
import styles from "./customers.module.css";
import ev from "./event.module.css";
import site from "./site.module.css";
import tix from "./tickets.module.css";

const GROUPS: ["" | C.Stage, string][] = [["", "All"], ["back", "Came back"], ["once", "Booked once"], ["quiet", "Gone quiet"], ["none", "Cancelled"]];
const SORTS: [C.Sort, string][] = [["spent", "Spent most"], ["last", "Booked last"], ["often", "Booked most often"], ["name", "Name"]];
const START = { q: "", group: "" as const, sort: "spent" as const };

/** Everyone who booked, over all events. */
export function CustomersList({ all, now }: { all: C.Person[]; now: string }) {
  const [f, setF] = useState<Parameters<typeof C.findPeople>[1]>(START);
  const { cut, first } = usePages();
  const look = (part: Partial<typeof f>) => { setF({ ...f, ...part }); first(); };
  const shown = C.findPeople(all, f);
  const { from, to, pager } = cut(shown.length);
  const n = (stage: C.Stage) => all.filter((p) => p.stage === stage).length;
  const spent = all.reduce((x, p) => x + p.spent, 0);
  const file = () => downloadCsv("customers.csv", [["Name", "Email", "Phone", "City", "Bookings", "Spent (INR)", "Last booked"], ...shown.map((p) => [p.name, p.email, p.phone, p.city, p.count, p.spent / 100, p.last && showTime(p.last)])]);

  return (
    <div className={site.page}>
      <div className={admin.head}><h1 className="display-3">Customers</h1><button type="button" className="btn outline sm" disabled={!shown.length} onClick={file}>Download</button></div>

      <section className={`${ev.house} ${styles.sum}`} aria-label="All customers">
        <div>
          <h2>{n("back")} of {all.length} {all.length === 1 ? "customer" : "customers"} came back</h2>
          <div className={styles.split} aria-hidden="true">{(["back", "once", "quiet"] as const).map((s) => <i key={s} data-of={s} style={{ flexGrow: n(s) }} hidden={!n(s)} />)}</div>
          <ul className={styles.key}>
            {([["back", "came back"], ["once", "booked once so far"], ["quiet", "gone quiet, no booking for six months"]] as const).map(([s, text]) => n(s) > 0 && <li key={s} data-of={s}><strong>{n(s)}</strong> {text}</li>)}
          </ul>
        </div>
        <dl>
          <div><dt>Spent in all</dt><dd>{formatInr(spent)}</dd></div>
          <div><dt>Average for each customer</dt><dd>{formatInr(Math.round(spent / all.length))}</dd></div>
        </dl>
      </section>

      <div className={site.bar} data-rows="">
        <div className={`${tix.tabs} ${site.tabs}`} role="group" aria-label="Customer groups">
          {GROUPS.map(([v, label]) => ({ v, label, count: C.findPeople(all, { ...f, group: v }).length })).filter((t) => !t.v || t.count > 0 || t.v === f.group)
            .map((t) => <button key={t.v} type="button" aria-pressed={f.group === t.v} onClick={() => look({ group: t.v })}>{t.label} <span>{t.count}</span></button>)}
        </div>
        <div className={site.tools}>
          <input type="search" placeholder="Name, email or city" aria-label="Search by name, email, phone or city" value={f.q} onChange={(e) => look({ q: e.target.value })} />
          <select aria-label="Order" value={f.sort} onChange={(e) => look({ sort: e.target.value as C.Sort })}>{SORTS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
        </div>
      </div>

      {shown.length ? (
        <section className={styles.book} aria-label="Customers">
          <div className={styles.top}><p>Bigger dot, more people</p><Months now={now} /></div>
          <ul>{shown.slice(from, to).map((p) => (
            <li key={p.id}>
              <div className={styles.who}><h3><Link href={`/customers/${p.id}`}>{p.name}</Link></h3><p>{p.city}</p></div>
              <Year list={p.list} now={now} />
              <div className={styles.spent}><strong>{formatInr(p.spent)}</strong><p>{p.count} {p.count === 1 ? "booking" : "bookings"}</p></div>
              <div className={styles.last} data-quiet={p.stage === "quiet" ? "" : undefined}><strong>{p.last ? C.ago(p.last, now) : "Cancelled"}</strong>{p.last && <p>last booked</p>}</div>
            </li>
          ))}</ul>
          {pager}
        </section>
      ) : (
        <section className={tix.blank}><h2>No customer matches that</h2><p>Check the spelling, or show everyone again.</p><button type="button" className="btn outline sm" onClick={() => setF(START)}>Show all customers</button></section>
      )}
    </div>
  );
}
