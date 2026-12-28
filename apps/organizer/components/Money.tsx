import Link from "next/link";
import type { ReactNode } from "react";
import type { Report } from "@tavaro/core/organizer";
import ui from "./ui.module.css";
import admin from "@tavaro/ui/admin.module.css";
import { formatInr } from "@tavaro/ui/format";
import { PagedTable } from "./Pages";
import { presets, type Range } from "@/lib/range";
import dash from "./dashboard.module.css";
import styles from "./money.module.css";

/** Which days a page covers. A plain form, so the choice is in the web address. */
export function Days({ range, today }: { range: Range; today: string }) {
  return (
    <div className={`${styles.days} no-print`}>
      <form key={`${range.from} ${range.to}`}>
        <label>From <input type="date" name="from" defaultValue={range.from} max={today} required /></label>
        <label>to <input type="date" name="to" defaultValue={range.to} max={today} required /></label>
        <button type="submit" className="btn outline sm">Show</button>
      </form>
      <nav aria-label="Quick choices">{presets(today).map(([name, x]) => <Link key={name} href={`?from=${x.from}&to=${x.to}`} aria-current={x.from === range.from && x.to === range.to ? "true" : undefined}>{name}</Link>)}</nav>
    </div>
  );
}

/** A table in its own box, with a download when it has one. `cols`: a name, and whether it is a number. */
export function Table({ title, note, file, cols, rows }: { title: string; note?: ReactNode; file?: string; cols: [name: string, number?: boolean][]; rows: { key: string; cells: ReactNode[] }[] }) {
  return (
    <section className={`${admin.panel} ${ui.flat} ${styles.sheet}`}>
      <header><h2>{title}</h2>{file && rows.length > 0 && <a href={file} className={ui.link}>Download</a>}</header>
      {note && <p className={dash.note}>{note}</p>}
      {rows.length > 0 && (
        <PagedTable className={`${admin.table} ${admin.stack}`} head={<tr>{cols.map(([name, num]) => <th key={name} className={num ? admin.num : undefined}>{name}</th>)}</tr>}>
          {rows.map((r) => <tr key={r.key}>{r.cells.map((c, i) => <td key={i} data-label={i ? cols[i][0] : undefined} className={cols[i][1] ? admin.num : undefined}>{c}</td>)}</tr>)}
        </PagedTable>
      )}
    </section>
  );
}

export const fileOf = (what: string, { from, to }: Range) => `/reports/export?what=${what}&from=${from}&to=${to}`;
/** What stays with you once every refund is sent. */
export const kept = (x: Report["totals"]) => x.taken - x.refunded - x.due;
export const money = (n: number) => (n ? formatInr(n) : "None");
