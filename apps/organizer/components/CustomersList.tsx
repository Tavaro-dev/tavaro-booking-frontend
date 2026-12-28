"use client";

import Link from "next/link";
import type { About, CustomerPage } from "@tavaro/core/organizer";
import { useCan } from "./Me";
import ui from "./ui.module.css";
import { formatInr } from "@tavaro/ui/format";
import * as C from "@/lib/customers";
import { CustomerFilters } from "./CustomerFilters";
import { CustomersHead } from "./CustomersHead";
import { ServerPager } from "./Pages";
import { Search } from "./Search";
import { useAsk } from "./useAsk";
import styles from "./customers.module.css";
import site from "./site.module.css";

const GROUPS: ["" | C.Stage, string][] = [["", "All"], ["back", "Came back"], ["once", "Booked once"], ["quiet", "Gone quiet"], ["none", "Cancelled"]];

type Props = Pick<CustomerPage, "found" | "all" | "spent" | "choices"> & { people: (C.Person & { about: About })[]; total: number; look: { q: string; group: "" | C.Stage; sort: C.Sort; page: number; per: number; only: C.Only }; sorts: [C.Sort, string][]; now: string };

/** Everyone who booked, over all events, a page at a time. */
export function CustomersList({ people, total, look: f, found, all, spent, choices, sorts, now }: Props) {
  const { ask } = useAsk();
  const mayDownload = useCan("export");
  const n = (stage: C.Stage) => all[stage];
  const everyone = n("back") + n("once") + n("quiet") + n("none");
  const file = `/customers/export?${new URLSearchParams({ q: f.q, group: f.group, sort: f.sort, ...f.only })}`;

  return (
    <div className={site.page}>
      <CustomersHead>{mayDownload && <a className="btn outline sm" href={file}>Download</a>}</CustomersHead>

      <section className={`${ui.house} ${styles.sum}`} aria-label="All customers">
        <div>
          <h2>{n("back")} of {everyone} {everyone === 1 ? "customer" : "customers"} came back</h2>
          <div className={styles.split} aria-hidden="true">{(["back", "once", "quiet"] as const).map((s) => <i key={s} data-of={s} style={{ flexGrow: n(s) }} hidden={!n(s)} />)}</div>
          <ul className={styles.key}>
            {([["back", "came back"], ["once", "booked once so far"], ["quiet", "gone quiet, no booking for six months"]] as const).map(([s, text]) => n(s) > 0 && <li key={s} data-of={s}><strong>{n(s)}</strong> {text}</li>)}
          </ul>
        </div>
        <dl>
          <div><dt>Spent in all</dt><dd>{formatInr(spent)}</dd></div>
          <div><dt>Average for each customer</dt><dd>{formatInr(Math.round(spent / everyone))}</dd></div>
        </dl>
      </section>

      <div className={site.bar} data-rows="">
        <div className={`${ui.tabs} ${site.tabs}`} role="group" aria-label="Customer groups">
          {GROUPS.map(([v, label]) => ({ v, label, count: v ? found[v] : found.back + found.once + found.quiet + found.none })).filter((t) => !t.v || t.count > 0 || t.v === f.group)
            .map((t) => <button key={t.v} type="button" aria-pressed={f.group === t.v} onClick={() => ask({ group: t.v })}>{t.label} <span>{t.count}</span></button>)}
        </div>
        <div className={ui.filters}>
          <Search q={f.q} onAsk={(q) => ask({ q })} placeholder="Name, phone or email" aria-label="Search by name, email, phone or city" />
          <select aria-label="Order" value={f.sort} onChange={(e) => ask({ sort: e.target.value })}>{sorts.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
        </div>
      </div>

      <CustomerFilters only={f.only} choices={choices} onAsk={ask} />

      {people.length ? (
        <section className={styles.book} aria-label="Customers">
          <ul>{people.map((p) => (
            <li key={p.id}>
              <div><h3><Link href={`/customers/${p.id}`}>{p.name}</Link></h3><p>{[p.city, p.about.missed && `Missed ${p.about.missed} of ${p.about.came + p.about.missed}`, p.about.news && "Wants offers"].filter(Boolean).join(" · ")}</p>{p.about.labels.length > 0 && <p className={styles.labels}>{p.about.labels.map((x) => <span key={x} className={styles.vip}>{x}</span>)}</p>}</div>
              <div className={styles.contact}><p>{p.phone}</p><p>{p.email}</p></div>
              <div className={styles.spent}><strong>{formatInr(p.spent)}</strong><p>{p.count} {p.count === 1 ? "booking" : "bookings"}</p></div>
              <div className={styles.last} data-quiet={p.stage === "quiet" ? "" : undefined}><strong>{p.last ? C.ago(p.last, now) : "Cancelled"}</strong>{p.last && <p>last booked</p>}</div>
            </li>
          ))}</ul>
          <ServerPager total={total} per={f.per} page={f.page} />
        </section>
      ) : (
        <section className={ui.blank}><h2>No customer matches that</h2><p>Check the spelling and the filters, or show everyone again.</p><button type="button" className="btn outline sm" onClick={() => ask({ q: "", group: "", ...Object.fromEntries(Object.keys(f.only).map((x) => [x, ""])) })}>Show all customers</button></section>
      )}
    </div>
  );
}
