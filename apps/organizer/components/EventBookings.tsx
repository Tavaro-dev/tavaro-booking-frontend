"use client";

import { useState } from "react";
import type { Booking } from "@tavaro/core/organizer";
import { ActionForm } from "@tavaro/ui/ActionForm";
import { formatInr } from "@tavaro/ui/format";
import { cancelBookingAction, markRefundedAction } from "@/app/actions";
import { dateParts, ticketsText } from "@/lib/events";
import { showTime } from "@/lib/tickets";
import { Status } from "./bits";
import { usePages } from "./Pages";
import tix from "./tickets.module.css";
import site from "./site.module.css";

/** `at` and `paid` are India time, `YYYY-MM-DDTHH:mm`. */
export type Guest = Omit<Booking, "startsAt" | "paidAt"> & { at: string; paid: string };
type Filter = "all" | Booking["status"];
const FILTERS: [Filter, string][] = [["all", "All"], ["paid", "Paid"], ["refund_due", "Refund due"], ["refunded", "Refunded"]];

const people = (list: Guest[]) => list.filter((x) => x.status === "paid").reduce((n, x) => n + x.people, 0);
const arrived = (list: Guest[]) => list.filter((x) => x.status === "paid").reduce((n, x) => n + x.arrived, 0);

/** Everyone who booked, under the date they are coming on. */
export function EventBookings({ list, download }: { list: Guest[]; download: string }) {
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Filter>("all");
  const [date, setDate] = useState("");
  const { cut, first } = usePages();
  if (!list.length) return <section className={tix.blank}><h2>No bookings yet</h2><p>Each guest shows up here as soon as they book.</p></section>;

  const tabs = FILTERS.map(([f, label]) => ({ f, label, count: list.filter((x) => f === "all" || x.status === f).length })).filter((t) => t.f === "all" || t.count > 0);
  const filter = tabs.some((t) => t.f === picked) ? picked : "all"; // the last refund can be marked as sent while its tab is open
  const dates = [...new Set(list.map((x) => x.at))].sort();
  const look = q.trim().toLowerCase();
  const found = list.filter((x) => (filter === "all" || x.status === filter) && (!date || x.at === date) && [x.code, x.name, x.email, x.phone].some((v) => (v ?? "").toLowerCase().includes(look))).sort((a, b) => a.at.localeCompare(b.at));
  const { from, to, pager } = cut(found.length);
  const groups = [...Map.groupBy(found.slice(from, to), (x) => x.at)];

  return (
    <>
      <div className={site.bar} data-rows="">
        <div className={`${tix.tabs} ${site.tabs}`} role="group" aria-label="Show bookings">
          {tabs.map((t) => <button key={t.f} type="button" aria-pressed={filter === t.f} onClick={() => { setPicked(t.f); first(); }}>{t.label} <span>{t.count}</span></button>)}
        </div>
        <div className={site.tools}>
          <input type="search" placeholder="Search bookings" aria-label="Search bookings" value={q} onChange={(e) => { setQ(e.target.value); first(); }} />
          {dates.length > 1 && <select aria-label="Date" value={date} onChange={(e) => { setDate(e.target.value); first(); }}><option value="">Every date</option>{dates.map((x) => <option key={x} value={x}>{showTime(x)}</option>)}</select>}
          <a href={download} className={tix.link}>Download</a>
        </div>
      </div>

      {groups.map(([at, rows]) => {
        const d = dateParts(at);
        const all = list.filter((x) => x.at === at);
        return (
          <section key={at} className={site.night} aria-label={showTime(at)}>
            <header><strong>{d.day}</strong><h2>{d.month}<small>{d.weekday}, {d.time}</small></h2><p>{arrived(all)} of {people(all)} {people(all) === 1 ? "person" : "people"} arrived</p></header>
            <ul>{rows.map((x) => <Row key={x.id} x={x} />)}</ul>
          </section>
        );
      })}
      {!found.length && <section className={tix.blank}><h2>No booking matches that</h2><p>Check the spelling, or show every booking again.</p><button type="button" className="btn outline sm" onClick={() => { setQ(""); setPicked("all"); setDate(""); }}>Show all bookings</button></section>}
      {pager}
    </>
  );
}

function Row({ x }: { x: Guest }) {
  const on = x.status === "paid";
  return (
    <li data-off={on ? undefined : ""}>
      <div className={site.who}><h3>{x.name}</h3><p><a href={`mailto:${x.email}`}>{x.email}</a></p><p><a href={`tel:${x.phone}`}>{x.phone}</a></p></div>
      <div><strong>{ticketsText(x.tickets)}</strong>{x.extras.length > 0 && <p>{x.extras.map((e) => `${e.count} ${e.name}`).join(", ")}</p>}<p>{x.code}</p><p>Booked {showTime(x.paid)}</p>
        {x.answers.length > 0 && <details><summary>{x.answers.length} {x.answers.length === 1 ? "answer" : "answers"}</summary>{x.answers.map((a, i) => <p key={i}>{a.question}{x.answers.some((o) => o.n > 0 && o.question === a.question) && `, ticket ${a.n + 1}`}: <strong>{a.value}</strong></p>)}</details>}</div>
      <div className={site.came}>
        {on && x.people <= 10 && <span aria-hidden="true">{Array.from({ length: x.people }, (_, i) => <i key={i} data-in={i < x.arrived ? "" : undefined} />)}</span>}
        {on ? <p>{x.arrived} of {x.people} arrived</p> : <p>Tickets stopped</p>}
      </div>
      <div className={site.paid}><strong>{x.total ? formatInr(x.total) : "Free"}</strong>{x.discount > 0 && <p>{formatInr(x.discount)} off</p>}{x.fee > 0 && <p>With {formatInr(x.fee)} fee</p>}<Status of={x.status} />{x.status === "refund_due" && <p>Payment {x.paymentId}</p>}</div>
      <div className={site.act}>
        {on && <ActionForm key="cancel" action={cancelBookingAction} id={x.id} submit="Cancel" yes="Cancel booking" plain danger confirm={`Cancel ${x.name}'s booking?\nTheir tickets stop working${x.total ? ` and ${formatInr(x.total)} becomes due as a refund` : ""}. This can't be undone.`} />}
        {x.status === "refund_due" && <ActionForm key="refund" action={markRefundedAction} id={x.id} submit="Mark refunded" plain confirm={`Mark ${x.name}'s booking as refunded?\nOnly do this after sending ${formatInr(x.total)} back in Razorpay.`} />}
      </div>
    </li>
  );
}
