"use client";

import Link from "next/link";
import { useState } from "react";
import { formatInr } from "@tavaro/ui/format";
import ui from "./ui.module.css";
import admin from "@tavaro/ui/admin.module.css";
import { sure } from "@tavaro/ui/sure";
import { downloadCsv } from "@/lib/csv";
import * as E from "@/lib/events";
import { mainProfile, runs } from "@/lib/settings";
import { showTime } from "@/lib/tickets";
import { Status } from "./bits";
import { usePages } from "./Pages";
import { useSettings } from "./TeamSettings";
import { deleteDraftAction } from "@/app/actions";
import styles from "./events.module.css";

const FILTERS: [E.Filter, string][] = [["now", "Current"], ["published", "On sale"], ["draft", "Drafts"], ["past", "Past or no date"], ["cancelled", "Cancelled"], ["all", "All"]];
const SORTS: Record<E.Sort, string> = { date: "Order by date", booked: "Most booked first", revenue: "Highest revenue first" };

const part = (at: string, o: Intl.DateTimeFormatOptions) => new Date(`${at}:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", ...o });
const time = (at: string) => showTime(at).split(", ").at(-1);
const pct = (e: E.Row) => (e.capacity ? Math.min(100, Math.round((e.sold / e.capacity) * 100)) : 0);

/** Every event: the ones in the booking system, and those still being written. */
export function EventsList({ events: all, now }: { events: E.Row[]; now: string }) {
  const [said, setSaid] = useState("");
  const [q, setQ] = useState("");
  const [picked, setFilter] = useState<E.Filter>("now");
  const [sort, setSort] = useState<E.Sort>("date");
  const { cut, first } = usePages();
  const settings = useSettings();

  const tabs = FILTERS.map(([f, label]) => ({ f, label, count: all.filter((e) => E.inFilter(e, f)).length })).filter((t) => t.f === "all" || (t.count > 0 && !(t.f === "now" && t.count === all.length)));
  const filter = tabs.some((t) => t.f === picked) ? picked : "all";
  const found = E.arrange(all, filter, q, sort).flatMap(([head, list]) => list.map((e) => ({ head, e })));
  const { from, to, pager } = cut(found.length);
  const groups = [...Map.groupBy(found.slice(from, to), (x) => x.head)];

  if (!all.length) {
    return (
      <section className={ui.blank}>
        <h2>Create your first event</h2>
        <p>Add the details, set up tickets, then publish it. You can save it as a draft at any time.</p>
        <Link href="/events/build?template=blank" className="btn solid sm">Create event</Link>
      </section>
    );
  }
  /** Only for a draft. An event in the booking system has records to keep, so it is cancelled instead. */
  const remove = async (e: E.Row) => {
    if (!(await sure(`Delete ${e.title}?\n${e.status === "draft" ? "Everything you added to it" : "Its page, tickets, bookings and guest lists"} will be gone for your whole team. This can't be undone.`, "Delete event", true))) return;
    const { error } = await deleteDraftAction(e.id).catch(() => ({ error: "We couldn't reach the booking system. Please try again." }));
    setSaid(error ?? `${e.title} was deleted.`);
  };
  const file = () => downloadCsv("tavaro-events.csv", [["Event", "Status", "Date", "Booked", "Places", "Revenue (INR)", "Refunds due"],
    ...found.map(({ e }) => [e.title, e.status, e.start.replace("T", " "), e.sold, e.capacity, e.revenue / 100, e.refundsDue])]);

  return (
    <div className={styles.page}>
      <div className={styles.bar} data-rows="">
        <div className={`${ui.tabs} ${styles.tabs}`} role="group" aria-label="Show events">
          {tabs.map((t) => <button key={t.f} type="button" aria-pressed={filter === t.f} onClick={() => { setFilter(t.f); first(); }}>{t.label} <span>{t.count}</span></button>)}
        </div>
        <div className={styles.tools}>
          <input type="search" className={admin.search} placeholder="Search events" aria-label="Search events" value={q} onChange={(e) => { setQ(e.target.value); first(); }} />
          <select className={admin.search} aria-label="Order" value={sort} onChange={(e) => { setSort(e.target.value as E.Sort); first(); }}>
            {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <button type="button" className={ui.link} onClick={file} disabled={!groups.length}>Download</button>
        </div>
      </div>

      <p className={ui.said} role="status" data-on={said ? "" : undefined}>{said}</p>

      {groups.map(([head, list]) => (
        <section key={head} aria-label={head || SORTS[sort]}>
          {head && <h2 className={styles.month}>{head}</h2>}
          <ul className={styles.list}>{list.map(({ e }) => <Event key={e.id} e={e} now={now} named={!!head} by={e.by && !runs(mainProfile(settings), e.by) ? e.by : undefined} onDelete={e.draft ? () => remove(e) : undefined} />)}</ul>
        </section>
      ))}
      {pager}
      {!groups.length && (
        <section className={ui.blank}>
          <h2>No event matches that</h2>
          <p>Check the spelling, or show every event again.</p>
          <button type="button" className="btn outline sm" onClick={() => { setQ(""); setFilter("all"); }}>Show all events</button>
        </section>
      )}
    </div>
  );
}

/** `named`: the row sits under its month, so the date itself leaves the month out. */
function Event({ e, now, named, by, onDelete }: { e: E.Row; now: string; named: boolean; by?: string; onDelete?: () => void }) {
  const draft = e.status === "draft";
  const coming = e.status === "published" && !e.past;
  const left = e.capacity - e.sold;
  return (
    <li className={styles.event} data-quiet={coming || draft ? undefined : ""}>
      {e.start ? (
        <time className={styles.date} dateTime={e.start}><strong>{part(e.start, { day: "numeric" })}</strong>{part(e.start, named && coming ? { weekday: "short" } : { month: "short", year: "numeric" })}</time>
      ) : <span className={styles.date}>{draft ? "No date yet" : "No date"}</span>}

      <div className={styles.name}>
        <div>
          <h3><Link href={e.href}>{e.title}</Link></h3>
          {e.liveAt ? <Status of="scheduled" /> : coming ? <Status of="published" /> : draft ? <Status of="draft" /> : e.status === "cancelled" && <Status of="cancelled" />}
          {coming && e.capacity > 0 && (left <= 0 ? <span className={admin.tag}>Sold out</span> : pct(e) >= 80 && <span className={admin.tag}>Almost full</span>)}
        </div>
        {e.start && <p>{time(e.start)}{coming && `, ${E.away(e.start, now)}`}{(e.dates ?? 0) > 1 && `, the next of ${e.dates} dates`}</p>}
        {by && <p>Organized by {by}</p>}
      </div>

      {draft ? <p className={styles.hint}>Nobody can see this yet. Publish it to start selling.</p> : <>
        <div className={styles.places}>
          <p><strong>{e.sold.toLocaleString("en-IN")}</strong> of {e.capacity.toLocaleString("en-IN")} places booked</p>
          <span aria-hidden="true"><i style={{ width: `${pct(e)}%` }} /></span>
        </div>
        <div className={styles.money}>
          <p><strong>{formatInr(e.revenue)}</strong> revenue</p>
          {e.refundsDue > 0 && <Link href={`${e.bookings}?status=refund_due`}>{e.refundsDue} {e.refundsDue === 1 ? "refund" : "refunds"} due</Link>}
        </div>
      </>}

      <div className={styles.actions}>
        {!draft && <Link className={ui.link} href={e.bookings} aria-label={`Bookings for ${e.title}`}>Bookings</Link>}
        {e.edit && <Link className={ui.link} href={e.edit} aria-label={`${e.draft ? "Finish draft" : "Edit"}: ${e.title}`}>{e.draft ? "Finish draft" : "Edit"}</Link>}
        <button type="button" className={`${ui.link} ${styles.manage}`} popoverTarget={`manage-${e.id}`} aria-label={`Manage ${e.title}`}>Manage</button>
        <nav id={`manage-${e.id}`} popover="auto" className={styles.menu} aria-label={`Manage ${e.title}`}>
          {e.menu.map(([label, href]) => <Link key={label} href={href}>{label}</Link>)}
          {onDelete ? <button type="button" onClick={onDelete}>Delete event</button> : e.status !== "cancelled" && <Link href={`${e.href}#cancel`} className={styles.danger}>Cancel event</Link>}
        </nav>
      </div>
    </li>
  );
}
