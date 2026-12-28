"use client";

import { useState } from "react";
import { formatInr } from "@tavaro/ui/format";
import admin from "@tavaro/ui/admin.module.css";
import type { Bar } from "@/lib/range";
import { Columns, when } from "./EventDashboard";
import styles from "./dashboard.module.css";

const TABS = { people: "People booked", taken: "Money paid" } as const;

/** What came in over time, one measure at a time, with every number in a table under it. */
export function SalesChart({ bars, first = "people", title, note }: { bars: Bar[]; first?: keyof typeof TABS; title: string; note?: string }) {
  const [what, setWhat] = useState(first);
  const total = bars.reduce((n, x) => n + x[what], 0);
  const show = (n: number) => (what === "taken" ? formatInr(n * 100) : n.toLocaleString("en-IN")); // the axis counts in rupees
  return (
    <section>
      <header className={styles.charthead}>
        <div><h2>{title}</h2><p className={styles.note}>{note ?? (total ? `${what === "taken" ? `${formatInr(total)} paid` : `${show(total)} ${total === 1 ? "person" : "people"} booked`} in this time` : "No bookings in this time")}</p></div>
        <div className={styles.filters}>
          <label><span className={styles.sr}>Show</span><select value={what} onChange={(e) => setWhat(e.target.value as keyof typeof TABS)}>{Object.entries(TABS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select></label>
        </div>
      </header>
      <Columns key={what} bars={bars.map((x) => ({ from: x.from, to: x.to, n: what === "taken" ? x.taken / 100 : x.people }))} show={show} unit={what === "people" ? ["person", "people"] : undefined} label={`${TABS[what]}, ${total ? (what === "taken" ? formatInr(total) : show(total)) : "none"} in total. The table below has every number.`} />
      <details className={styles.table}><summary>Show as a table</summary>
        <table className={admin.table}><thead><tr><th>When</th><th className={admin.num}>People</th><th className={admin.num}>Paid</th></tr></thead><tbody>{[...bars].reverse().map((x) => <tr key={x.from}><td>{when(x)}</td><td className={admin.num}>{x.people}</td><td className={admin.num}>{formatInr(x.taken)}</td></tr>)}</tbody></table>
      </details>
    </section>
  );
}
