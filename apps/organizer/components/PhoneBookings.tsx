"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import type { Booking, EventAdmin, GuestList } from "@tavaro/core/organizer";
import { PAID_BY, type ListChange, type PaidBy } from "@tavaro/core/rules";
import { formatDate, formatInr, formatTime } from "@tavaro/ui/format";
import { sure } from "@tavaro/ui/sure";
import { guestListsAction } from "@/app/actions";
import { ticketsText } from "@/lib/events";
import { paise, phoneOk, phoneSums, whatsapp, type Gst } from "@/lib/phone";
import { Problem } from "./GuestPages";
import { Box } from "./PublishStep";
import { Field, Select } from "./TicketsStep";
import b from "./builder.module.css";
import tix from "./tickets.module.css";
import guests from "./guests.module.css";
import styles from "./phone.module.css";

/** Someone who still has to pay. `at` is their date, `left` null without a time to pay by. */
export type Hold = NonNullable<GuestList["holds"]>[number] & { at: string; left: { text: string; soon: boolean } | null };
type Act = (x: ListChange) => Promise<{ error?: string; ok?: string }>;
type Shop = { event: string; slots: EventAdmin["slots"]; tickets: EventAdmin["ticketTypes"]; gst: Gst };

/** Sends one change to the booking system, then loads the page again. */
export function useLists(event: string): Act {
  const router = useRouter();
  return async (x) => {
    const result = await guestListsAction(event, x).catch(() => ({ error: "Couldn't reach the booking system. Check your connection and try again." }));
    if (!result.error) router.refresh();
    return result;
  };
}

const payText = (name: string, event: string, total: number, url: string) => `Hi ${name}, your tickets for ${event} are held. Please pay ${formatInr(total)} here: ${url}`;
const Ways = ({ value, set, link }: { value: string; set: (v: string) => void; link?: boolean }) => (
  <div className={styles.ways}>
    {[...(link ? [["link", "Send a payment link"]] : []), ...Object.entries(PAID_BY)].map(([v, label]) => (
      <label key={v}><input type="radio" name="pay" value={v} checked={value === v} onChange={() => set(v)} />{label}</label>
    ))}
  </div>
);

/** The top of an event's bookings: add someone who called, then the totals (`children`). */
export function PhoneBookings({ id, open, children, ...shop }: Shop & { id: string; open: boolean; children: ReactNode }) {
  const act = useLists(id);
  const [adding, setAdding] = useState(false);
  return (
    <>
      <div className={b.topbar}><h1 className="display-3">Bookings and attendees</h1>{open && <div><button type="button" className="btn solid sm" onClick={() => setAdding(true)}>Add booking</button></div>}</div>
      {children}
      {adding && <AddBooking {...shop} act={act} onClose={() => setAdding(false)} />}
    </>
  );
}

/** One booking as a ticket. It is only an outline until the money is in. */
export function Ticket({ state, amount, note, name, tickets, phone, email, more, side, children }: { state: "unpaid" | "late" | Booking["status"]; amount: number; note: ReactNode; name: string; tickets: string; phone: string; email: string; more?: ReactNode; side: ReactNode; children: ReactNode }) {
  return (
    <li className={styles.booking} data-state={state}>
      <div className={styles.stub}><strong>{amount ? formatInr(amount) : "Free"}</strong><div>{note}</div></div>
      <div className={styles.body}>
        <div>
          <h3>{name}</h3>
          <p>{ticketsText(tickets)}</p>
          {more}
          <p className={styles.reach}><a href={`tel:${phone}`}>{phone}</a><a href={`mailto:${email}`}>{email}</a></p>
        </div>
        {side}
      </div>
      <div className={styles.send}>{children}</div>
    </li>
  );
}

/** One person who still has to pay, with what the team can do next. */
export function HoldRow({ h, event, act, onSaid }: { h: Hold; event: string; act: Act; onSaid: (text: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [paying, setPaying] = useState(false);
  const save = async (x: ListChange, text: string) => {
    setBusy(true);
    const { error } = await act(x);
    setBusy(false);
    onSaid(error || text);
  };
  const copy = () => navigator.clipboard.writeText(h.payUrl).then(() => onSaid("Payment link copied."), () => onSaid(`Couldn't copy it. The payment link is ${h.payUrl}`));
  const unpaid = h.status === "unpaid";
  return (
    <Ticket
      state={unpaid ? "unpaid" : "late"} amount={h.total} name={h.contactName} tickets={h.tickets || `${h.quantity} ${h.ticketName}`} phone={h.contactPhone} email={h.contactEmail}
      note={!unpaid ? <p>Time ran out</p> : h.left && h.payBy && <><p data-soon={h.left.soon ? "" : undefined}>{h.left.text}</p><small>Pay by {formatTime(h.payBy)}</small><small>{formatDate(h.payBy)}</small></>}
      side={unpaid ? <button type="button" className="btn solid sm" disabled={busy} onClick={() => setPaying(true)}>Mark as paid</button> : <button type="button" className="btn outline sm" disabled={busy} onClick={() => save({ do: "cancel", id: h.id }, `${h.contactName} was removed.`)}>Remove</button>}
    >
      {unpaid ? <>
        <span>{h.payUrl ? "Send payment link" : "Payment link"}</span>
        {h.payUrl && <a className={tix.link} href={whatsapp(h.contactPhone, payText(h.contactName, event, h.total, h.payUrl))} target="_blank" rel="noreferrer">WhatsApp</a>}
        <button type="button" className={tix.link} disabled={busy} onClick={() => save({ do: "link", id: h.id }, `Payment link emailed to ${h.contactEmail}.`)}>Email</button>
        {h.payUrl && <button type="button" className={tix.link} disabled={busy} onClick={copy}>Copy</button>}
        <button type="button" className={`${tix.link} ${styles.stop}`} disabled={busy} onClick={async () => { if (await sure(`Cancel ${h.contactName}'s booking?\nThe held tickets go back on sale and the payment link stops working.`, "Cancel booking", true)) await save({ do: "cancel", id: h.id }, `${h.contactName}'s booking was cancelled.`); }}>Cancel booking</button>
      </> : <span>These tickets are back on sale</span>}
      {paying && <MarkPaid h={h} onClose={() => setPaying(false)} onPaid={(paidBy) => { setPaying(false); void save({ do: "collect", id: h.id, paidBy }, `${h.contactName} is marked as paid. Tickets were emailed to ${h.contactEmail}.`); }} />}
    </Ticket>
  );
}

function MarkPaid({ h, onPaid, onClose }: { h: Hold; onPaid: (by: PaidBy) => void; onClose: () => void }) {
  const [by, setBy] = useState("");
  return (
    <Box title={`How did ${h.contactName} pay?`} onClose={onClose}>
      <form className={guests.form} onSubmit={(e) => { e.preventDefault(); if (by) onPaid(by as PaidBy); }}>
        <Ways value={by} set={setBy} />
        <p className={b.note}>Only do this once you have the {formatInr(h.total)}. Their tickets are emailed straight away.</p>
        <button type="submit" className="btn solid sm" disabled={!by}>Mark as paid</button>
      </form>
    </Box>
  );
}

const HOURS = [["2", "2 hours"], ["24", "1 day"], ["48", "2 days"], ["72", "3 days"], ["168", "7 days"]] as const;
const EMPTY = { name: "", phone: "", email: "", hours: "24", pay: "" };

/** Everything to book for a caller, in the order you would ask them. */
function AddBooking({ event, slots, tickets, gst, act, onClose }: Shop & { act: Act; onClose: () => void }) {
  const fresh = () => Object.fromEntries(tickets.map((t) => [t.id, { count: tickets.length === 1 ? "1" : "", price: String(t.price / 100) }]));
  const [f, setF] = useState(EMPTY);
  const [slot, setSlot] = useState(slots[0]?.id ?? "");
  const [want, setWant] = useState(fresh);
  const [wrong, setWrong] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ total: number; url: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const put = (part: Partial<typeof f>) => { setF({ ...f, ...part }); setWrong(""); };
  const name = f.name.trim(), email = f.email.trim(), phone = f.phone.trim();

  const lines = tickets.map((type) => ({ type, count: Number(want[type.id].count || 0), price: paise(want[type.id].price) })).filter((l) => l.count !== 0);
  const { total, gst: tax } = phoneSums(lines.map((l) => ({ ...l, price: l.price ?? 0 })), gst);
  const free = lines.length > 0 && total === 0;
  const link = !free && f.pay === "link";

  const problem = () => {
    if (!name) return "Enter their name.";
    if (!phoneOk(phone)) return "Enter a full phone number.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Enter a full email address. Their tickets go there.";
    if (!lines.length) return "Enter how many tickets they want.";
    if (lines.some((l) => !Number.isInteger(l.count) || l.count < 1 || l.count > 1000)) return "Enter how many tickets as a whole number.";
    if (lines.some((l) => l.price === null)) return "Enter each price in rupees, or 0 if it is free.";
    return !free && !f.pay ? "Choose how they are paying." : "";
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const text = problem();
    if (text) return setWrong(text);
    setBusy(true);
    const { error, ok } = await act({
      do: "paid", id: "", contactName: name, contactPhone: phone, contactEmail: email, slotId: slot, payHours: Number(f.hours),
      items: lines.map((l) => ({ ticketTypeId: l.type.id, quantity: l.count, unitPriceMinor: l.price! })),
      collect: !free && !link, paidBy: free || link ? null : (f.pay as PaidBy),
    });
    setBusy(false);
    if (error) return setWrong(error);
    setDone({ total, url: link && ok && ok !== "Saved." ? ok : "" });
  };

  if (done) return (
    <Box key="done" title={done.url ? `Tickets held for ${name}` : `${name} is booked`} onClose={onClose}>
      <p>{done.url ? `We emailed ${email} a link to pay ${formatInr(done.total)}. If they would rather have it on WhatsApp, send it from here.` : `Their tickets were emailed to ${email}.`}</p>
      <div className={styles.next}>
        {done.url && <a className="btn solid sm" href={whatsapp(phone, payText(name, event, done.total, done.url))} target="_blank" rel="noreferrer">Send on WhatsApp</a>}
        {done.url && <button type="button" className="btn outline sm" onClick={() => navigator.clipboard.writeText(done.url).then(() => setCopied(true), () => setCopied(false))}>{copied ? "Copied" : "Copy link"}</button>}
        <button type="button" className={`btn ${done.url ? "outline" : "solid"} sm`} onClick={() => { setF(EMPTY); setWant(fresh()); setDone(null); setCopied(false); }}>Add another</button>
      </div>
    </Box>
  );

  return (
    <Box title="Add booking" onClose={onClose}>
      <form className={guests.form} noValidate onSubmit={submit}>
        <Field label="Name" value={f.name} set={(v) => put({ name: v })} />
        <div className={styles.pair}>
          <Field label="Phone" value={f.phone} set={(v) => put({ phone: v })} />
          <Field label="Email" value={f.email} set={(v) => put({ email: v })} />
        </div>
        {slots.length > 1 && <Select label="Date" value={slot} set={setSlot} options={slots.map((s) => [s.id, formatDate(s.startsAt.toISOString())])} />}
        <fieldset className={styles.group}>
          <legend>Tickets</legend>
          {tickets.map((t) => {
            const set = (part: Partial<{ count: string; price: string }>) => { setWant({ ...want, [t.id]: { ...want[t.id], ...part } }); setWrong(""); };
            return (
              <div key={t.id} className={styles.ticket}>
                <span><strong>{t.name}</strong><small>Usually {t.price ? formatInr(t.price) : "free"}</small></span>
                <label className={b.field}>How many<input type="number" min={0} max={1000} inputMode="numeric" placeholder="0" aria-label={`How many ${t.name}`} value={want[t.id].count} onChange={(e) => set({ count: e.target.value })} /></label>
                <label className={b.field}>Price each, ₹<input inputMode="decimal" autoComplete="off" aria-label={`Price of each ${t.name} in rupees`} value={want[t.id].price} onChange={(e) => set({ price: e.target.value })} /></label>
              </div>
            );
          })}
        </fieldset>
        <p className={styles.sum} role="status"><span>Total{tax > 0 && <small>With {formatInr(tax)} GST</small>}</span><strong>{free ? "Free" : formatInr(total)}</strong></p>
        {!free && (
          <fieldset className={styles.group}>
            <legend>How are they paying?</legend>
            <Ways link value={f.pay} set={(pay) => put({ pay })} />
            {link && <Select label="Hold the tickets for" value={f.hours} set={(hours) => put({ hours })} options={HOURS.map(([v, t]) => [v, t])} />}
            {f.pay && !link && <p className={b.note}>Only choose this once you have the money. Their tickets are emailed straight away.</p>}
          </fieldset>
        )}
        <div role="alert"><Problem text={wrong} /></div>
        <button type="submit" className="btn solid sm" disabled={busy}>{busy ? "Saving…" : link ? "Hold tickets and send link" : "Book and email tickets"}</button>
      </form>
    </Box>
  );
}
