"use client";

import { useState } from "react";
import admin from "@tavaro/ui/admin.module.css";
import { sure } from "@tavaro/ui/sure";
import { downloadCsv } from "@/lib/csv";
import * as F from "@/lib/offline";
import { leftOf } from "@/lib/guests";
import type { Options } from "@/lib/options";
import * as P from "@/lib/publish";
import { slug } from "@/lib/sales";
import * as T from "@/lib/tickets";
import { WAYS, waysOn } from "@/lib/tax";
import type { Draft } from "./EventBuilder";
import { Find } from "./EventDashboard";
import { usePages } from "./Pages";
import b from "./builder.module.css";
import dash from "./dashboard.module.css";
import opt from "./options.module.css";
import tix from "./tickets.module.css";

const LABEL: Record<F.Status, string> = { unpaid: "Unpaid", late: "Time ran out", paid: "Paid", cancelled: "Cancelled" };
const wayLabel = (x: F.Booking) => WAYS.find((w) => w.way === x.way)!.label;
const RANK: F.Status[] = ["late", "unpaid", "paid", "cancelled"];

export function OfflineBookings({ d, onChange, onGo }: { d: Draft; onChange: (o: Options) => void; onGo: (step: P.Step, tab?: string) => void }) {
  const o = d.options.offline;
  const [now, setNow] = useState(T.indiaNow);
  const [q, setQ] = useState("");
  const [only, setOnly] = useState<F.Status | "all">("all");
  const [said, setSaid] = useState("");
  const { cut, first } = usePages();
  const live = P.stateOf(d.pub, now) !== "draft";
  const on = waysOn(o).length > 0;
  // What needs doing comes first, and the soonest deadline first within that.
  const list = (live && d.pub.sample ? F.offlineBookings(d, now) : []).map((x) => ({ ...x, ...d.guests.edits[x.code] })).sort((x, y) => RANK.indexOf(x.status) - RANK.indexOf(y.status) || x.due.localeCompare(y.due));
  const look = q.trim().toLowerCase();
  const shown = list.filter((x) => (only === "all" || x.status === only) && [x.name, x.email, x.phone, x.code, x.ticketName, wayLabel(x)].some((v) => v.toLowerCase().includes(look)));
  const { from, to, pager } = cut(shown.length);
  const count = (s: F.Status) => list.filter((x) => x.status === s).length;

  const save = (part: Partial<typeof o>, text: string) => { setNow(T.indiaNow()); onChange({ ...d.options, offline: { ...o, ...part } }); setSaid(text); };
  const pay = async (x: F.Booking) => {
    if (x.status === "late" && leftOf(d, now, x.on)[x.ticket] < x.count) return setSaid(`${x.name}'s place has been taken since, and there aren't ${x.count} ${x.ticketName} left. Add more tickets first.`);
    if (x.status === "late" && !(await sure(`Mark ${x.code} as paid?\n${x.name}'s time to pay ran out, and the place went back on sale. This gives it back to them.`, "Mark as paid"))) return;
    save({ paid: { ...o.paid, [x.code]: T.indiaNow() } }, `${x.code} marked as paid. ${x.way === "venue" ? `${x.name} is all set.` : `Once emails are connected, ${x.name} will get their ticket.`}`);
  };
  const undo = (x: F.Booking) => save({ paid: Object.fromEntries(Object.entries(o.paid).filter(([code]) => code !== x.code)) }, `${x.code} is no longer marked as paid.`);
  const cancel = async (x: F.Booking) => { if (await sure(`Cancel ${x.name}'s booking ${x.code}?\nThis can't be undone.`, "Cancel booking", true)) save({ cancelled: [...o.cancelled, x.code] }, `${x.code} cancelled.`); };
  const file = () => downloadCsv(`${slug(d.title) || "event"}-offline-bookings.csv`, [["Booking", "Booked on", "Name", "Email", "Phone", "Tickets", "Ticket type", "Paying by", "Total (INR)", "Status", "Pay by", "Paid on"], ...list.map((x) => [x.code, T.showTime(x.at), x.name, x.email, x.phone, x.count, x.ticketName, wayLabel(x), x.total, LABEL[x.status], x.due && T.showTime(x.due), x.paidAt && T.showTime(x.paidAt)])]);

  return (
    <div className={b.main}>
      <div className={opt.head}><h1 className="display-3">Offline bookings</h1><p>Guests who booked and pay you directly. Mark each one as paid when the money reaches you.</p></div>
      {!live || (!on && !list.length) ? (
        <section className={tix.blank}><h2>{live ? "Offline payments are off" : "Publish the event first"}</h2><p>{live ? "Turn on a way to pay offline, and those bookings show up here." : "Offline bookings show up here once it is published."}</p><button type="button" className="btn solid sm" onClick={() => onGo(live ? "offline" : "publish")}>{live ? "Set up offline payments" : "Go to Publish"}</button></section>
      ) : (
        <>
          <dl className={dash.stats}>
            <div><dt>To collect</dt><dd>{T.rupees(F.owed(list, "unpaid"))}</dd><dd>{count("unpaid")} unpaid</dd></div>
            <div><dt>Collected</dt><dd>{T.rupees(F.owed(list, "paid"))}</dd><dd>{count("paid")} paid</dd></div>
            <div><dt>Time ran out</dt><dd>{count("late")}</dd><dd>{count("late") ? "These places are back on sale" : "Nobody is late"}</dd></div>
          </dl>
          {d.pub.sample && <p className={b.note}>These are sample bookings, not real ones.</p>}
          <p className={tix.said} role="status" data-on={said ? "" : undefined}>{said}</p>
          <Find q={q} setQ={(v) => { setQ(v); first(); }} label="Search name, phone, email or booking" button="Download list" disabled={!list.length} onSave={file} />
          <div className={b.pills} style={{ marginTop: 0 }} data-rows="">{([["all", `All ${list.length}`], ...RANK.map((s) => [s, `${LABEL[s]} ${count(s)}`])] as [typeof only, string][]).map(([v, t]) => <button key={v} type="button" className={b.pill} aria-pressed={only === v} data-on={only === v ? "" : undefined} onClick={() => { setOnly(v); first(); }}>{t}</button>)}</div>
          {shown.length ? (
            <div className={`${admin.panel} ${dash.flat}`}><table className={`${admin.table} ${admin.stack}`}>
              <thead><tr><th>Guest</th><th>Booking</th><th>Paying by</th><th className={admin.num}>Total</th><th>Status</th></tr></thead>
              <tbody>{shown.slice(from, to).map((x) => (
                <tr key={x.code}>
                  <td>{x.name}</td>
                  <td data-label="Booking"><span>{x.code}<small>{x.count} {x.ticketName}</small><small>{x.phone}</small></span></td>
                  <td data-label="Paying by"><span>{wayLabel(x)}{x.way === "venue" && x.total >= F.CASH_LIMIT && x.status !== "paid" && x.status !== "cancelled" && <small>Too much to take in cash</small>}</span></td>
                  <td data-label="Total" className={admin.num}>{T.rupees(x.total)}</td>
                  <td data-label="Status"><span className={opt.status}>
                    <span>{LABEL[x.status]}{x.status !== "cancelled" && <small>{x.status === "paid" ? T.showTime(x.paidAt) : x.status === "late" ? `Was due ${T.showTime(x.due)}` : x.way === "venue" ? "Pays on arrival" : `Pay by ${T.showTime(x.due)}`}</small>}</span>
                    {x.status === "paid" ? <button type="button" className={tix.link} aria-label={`Undo, ${x.code} is not paid`} onClick={() => undo(x)}>Undo</button>
                    : x.status !== "cancelled" && <span className={tix.actions}><button type="button" className={tix.link} aria-label={`Mark ${x.code} as paid`} onClick={() => pay(x)}>Mark as paid</button><button type="button" className={tix.link} aria-label={`Cancel ${x.code}`} onClick={() => cancel(x)}>Cancel</button></span>}
                  </span></td>
                </tr>
              ))}</tbody>
            </table></div>
          ) : <p className={opt.empty}>{list.length ? "No booking matches that." : "No offline bookings yet."}</p>}
          {pager}
        </>
      )}
    </div>
  );
}
