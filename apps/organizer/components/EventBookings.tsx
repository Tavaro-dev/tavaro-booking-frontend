"use client";

import { useState } from "react";
import { ActionForm, type Result } from "@tavaro/ui/ActionForm";
import { formatInr } from "@tavaro/ui/format";
import { cancelBookingAction, markRefundedAction, sendTicketsAction } from "@/app/actions";
import { dateParts, type Guest } from "@/lib/events";
import { paidByText, paidDirect } from "@/lib/phone";
import { showTime } from "@/lib/tickets";
import { GuestDetails } from "./GuestDetails";
import { Said } from "./GuestPages";
import { usePages } from "./Pages";
import { Box } from "./PublishStep";
import { HoldRow, Ticket, useLists, type Hold } from "./PhoneBookings";
import b from "./builder.module.css";
import styles from "./phone.module.css";
import tix from "./tickets.module.css";
import site from "./site.module.css";

type Filter = "all" | "waiting" | Guest["status"];
const FILTERS: [Filter, string][] = [["all", "All"], ["paid", "Paid"], ["waiting", "Waiting for payment"], ["refund_due", "Refund due"], ["refunded", "Refunded"], ["cancelled", "Cancelled"]];

const people = (list: Guest[]) => list.filter((x) => x.status === "paid").reduce((n, x) => n + x.people, 0);
const arrived = (list: Guest[]) => list.filter((x) => x.status === "paid").reduce((n, x) => n + x.arrived, 0);

/** Everyone who booked, under the date they are coming on. Those who still have to pay (`holds`, soonest first) come before the rest. */
export function EventBookings({ id, event, list, holds }: { id: string; event: string; list: Guest[]; holds: Hold[] }) {
  const act = useLists(id);
  const [said, setSaid] = useState("");
  const [open, setOpen] = useState<Guest | null>(null);
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Filter>("all");
  const [date, setDate] = useState("");
  const { cut, first } = usePages();
  const rows = [
    ...holds.map((h) => ({ at: h.at, state: "waiting" as Filter, find: [h.contactName, h.contactEmail, h.contactPhone], ticket: <HoldRow key={h.id} h={h} event={event} act={act} onSaid={setSaid} /> })),
    ...list.map((x) => ({ at: x.at, state: x.status as Filter, find: [x.code, x.name, x.email, x.phone], ticket: <Row key={x.id} x={x} onSaid={setSaid} onOpen={() => setOpen(x)} /> })),
  ];
  if (!rows.length) return <><Said text={said} /><section className={tix.blank}><h2>No bookings yet</h2><p>Each guest shows up here as soon as they book. When someone calls instead, use Add booking.</p></section></>;

  const tabs = FILTERS.map(([f, label]) => ({ f, label, count: rows.filter((x) => f === "all" || x.state === f).length })).filter((t) => t.f === "all" || t.f === "waiting" || t.count > 0);
  const filter = tabs.some((t) => t.f === picked) ? picked : "all"; // the last refund can be marked as sent while its tab is open
  const dates = [...new Set(rows.map((x) => x.at))].sort();
  const look = q.trim().toLowerCase();
  const found = rows.filter((x) => (filter === "all" || x.state === filter) && (!date || x.at === date) && x.find.some((v) => (v ?? "").toLowerCase().includes(look))).sort((a, b) => a.at.localeCompare(b.at));
  const { from, to, pager } = cut(found.length, true);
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
          {list.length > 0 && <a href={`/events/${id}/bookings/export`} className={tix.link}>Download</a>}
        </div>
      </div>

      <Said text={said} />
      {filter === "waiting" && found.length > 0 && <p className={styles.held}>We hold these tickets until the time runs out. Then they go back on sale.</p>}

      {groups.map(([at, shown]) => {
        const d = dateParts(at);
        const all = list.filter((x) => x.at === at);
        return (
          <section key={at} className={site.night} aria-label={showTime(at)}>
            <header><strong>{d.day}</strong><h2>{d.month}<small>{d.weekday}, {d.time}</small></h2>{people(all) > 0 && <p>{arrived(all)} of {people(all)} {people(all) === 1 ? "person" : "people"} arrived</p>}</header>
            <ul>{shown.map((x) => x.ticket)}</ul>
          </section>
        );
      })}
      {!found.length && (filter === "waiting" && !look && !date
        ? <section className={tix.blank}><h2>Nobody is waiting to pay</h2><p>When you add a booking and send a payment link, it stays here until they pay.</p></section>
        : <section className={tix.blank}><h2>No booking matches that</h2><p>Check the spelling, or show every booking again.</p><button type="button" className="btn outline sm" onClick={() => { setQ(""); setPicked("all"); setDate(""); }}>Show all bookings</button></section>)}
      {pager}
      {open && <GuestDetails x={open} event={event} onClose={() => setOpen(null)} />}
    </>
  );
}

const NAMES: Record<Guest["status"], string> = { paid: "Paid", refund_due: "Refund due", refunded: "Refunded", cancelled: "Cancelled" };

function Row({ x, onOpen, onSaid }: { x: Guest; onOpen: () => void; onSaid: (text: string) => void }) {
  const [stopping, setStopping] = useState(false);
  const on = x.status === "paid";
  const direct = paidDirect(x.paidBy);
  return (
    <Ticket
      state={x.status} amount={x.total} name={x.name} tickets={x.tickets} phone={x.phone} email={x.email}
      note={<><p>{NAMES[x.status]}</p>{x.total > 0 && paidByText(x.paidBy) && <small>{paidByText(x.paidBy)}</small>}{x.discount > 0 && <small>{formatInr(x.discount)} off</small>}{x.fee > 0 && <small>With {formatInr(x.fee)} fee</small>}</>}
      more={<>{x.stopped && <p>{x.stopped.by ? `Cancelled by ${x.stopped.by}` : "Cancelled"}{x.stopped.why && `: ${x.stopped.why}`}</p>}{x.ticketsUnsent && <p className={styles.unsent}>The email with their tickets didn&apos;t go out. Use Send tickets to try again.</p>}{x.extras.length > 0 && <p>{x.extras.map((e) => `${e.count} ${e.name}`).join(", ")}</p>}{x.status === "refund_due" && !direct && <p>Payment {x.paymentId}</p>}</>}
      side={x.status === "refund_due"
        ? <ActionForm key="refund" action={markRefundedAction} id={x.id} submit="Mark refunded" small confirm={`Mark ${x.name}'s booking as refunded?\nOnly do this after sending ${formatInr(x.total)} back ${direct ? "to them yourself" : "in Razorpay"}. We'll email them that it's sent.`} />
        : <div className={styles.came}>
            {on && x.people <= 10 && <span aria-hidden="true">{Array.from({ length: x.people }, (_, i) => <i key={i} data-in={i < x.arrived ? "" : undefined} />)}</span>}
            <p>{on ? `${x.arrived} of ${x.people} arrived` : "Tickets stopped"}</p>
          </div>}
    >
      <span>{x.code}</span>
      <button type="button" className={tix.link} aria-label={`Details of ${x.name}, ${x.code}`} onClick={onOpen}>Details</button>
      {on && <ActionForm key="tickets" action={sendTicketsAction} id={x.id} submit="Send tickets" plain confirm={`Send ${x.name} their tickets again?\nThey go to ${x.email}.`} />}
      {on && <button type="button" className={`${tix.link} ${styles.stop}`} onClick={() => setStopping(true)}>Cancel booking</button>}
      {stopping && <CancelBooking x={x} onClose={() => setStopping(false)} onSaid={onSaid} />}
    </Ticket>
  );
}

/** Asks what happens to the money, and why. When the team took it themselves, only they know if any came in. */
function CancelBooking({ x, onClose, onSaid }: { x: Guest; onClose: () => void; onSaid: (text: string) => void }) {
  const ask = paidDirect(x.paidBy);
  const [money, setMoney] = useState(ask ? "" : "due");
  const cancel = async (before: Result, form: FormData) => {
    const result = await cancelBookingAction(before, form);
    if (result.ok) {
      onSaid(`${x.name}'s booking was cancelled. ${x.total && money === "due" ? `${formatInr(x.total)} is due back to them.` : "There is nothing to refund."}`);
      onClose();
    }
    return result;
  };
  const choice = (value: string, title: string, note: string) => (
    <div className={styles.link}><label><input type="radio" name="money" value={value} required checked={money === value} onChange={() => setMoney(value)} /><strong>{title}</strong><small>{note}</small></label></div>
  );
  return (
    <Box title={`Cancel ${x.name}'s booking?`} onClose={onClose}>
      <p>Their tickets stop working{!ask && x.total > 0 && ` and ${formatInr(x.total)} becomes due as a refund`}. We&apos;ll email them that it&apos;s cancelled. This can&apos;t be undone.</p>
      <ActionForm action={cancel} id={x.id} submit="Cancel booking" small className={styles.money}>
        {ask && <fieldset className={styles.group}>
          <legend>Do you need to return any money?</legend>
          {choice("due", `Yes, return ${formatInr(x.total)}`, "It waits under Refund due until you send the money and mark it refunded.")}
          {choice("none", "No, it was added by mistake", "For a double entry, or money that never came. No refund email is sent.")}
        </fieldset>}
        <label className={b.field}><span>Reason (optional)</span><textarea name="reason" rows={2} maxLength={300} /><small className={b.note}>Only your team sees this.</small></label>
      </ActionForm>
    </Box>
  );
}
