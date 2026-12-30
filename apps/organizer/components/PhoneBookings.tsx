"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { Booking, EventAdmin, GuestList } from "@tavaro/core/organizer";
import { PAID_BY, type ListChange, type PaidBy } from "@tavaro/core/rules";
import { formatDate, formatInr, formatTime } from "@tavaro/ui/format";
import { sure } from "@tavaro/ui/sure";
import { guestListsAction } from "@/app/actions";
import { ticketsText } from "@/lib/events";
import { paise, phoneOk, phoneSums, sameGuest, whatsapp, type Booked, type Gst } from "@/lib/phone";
import { Box } from "./PublishStep";
import { Field, Select } from "./TicketsStep";
import b from "./builder.module.css";
import tix from "./tickets.module.css";
import guests from "./guests.module.css";
import styles from "./phone.module.css";

/** Someone who still has to pay. `at` is their date, `left` null without a time to pay by. */
export type Hold = NonNullable<GuestList["holds"]>[number] & { at: string; left: { text: string; soon: boolean } | null };
type Act = (x: ListChange) => Promise<{ error?: string; ok?: string }>;
type Shop = { event: string; slots: EventAdmin["slots"]; tickets: EventAdmin["ticketTypes"]; gst: Gst; /** Everyone who has a booking, to notice one added twice. */ booked: Booked[] };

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
const Ways = ({ value, set }: { value: string; set: (v: string) => void }) => (
  <div className={styles.ways}>
    {Object.entries(PAID_BY).map(([v, label]) => (
      <label key={v}><input type="radio" name="pay" value={v} checked={value === v} onChange={() => set(v)} />{label}</label>
    ))}
  </div>
);

/** The top of an event's bookings: add someone who called, then the totals (`children`). */
export function PhoneBookings({ id, open, children, ...shop }: Shop & { id: string; open: boolean; children: ReactNode }) {
  const act = useLists(id);
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  return (
    <>
      <div className={b.topbar}><h1 className="display-3">Bookings and attendees</h1>{open && <div><button type="button" className="btn solid sm" onClick={() => { router.refresh(); setAdding(true); }}>Add booking</button></div>}</div>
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

const HOLDS = [["10", "10 minutes"], ["30", "30 minutes"], ["60", "1 hour"], ["120", "2 hours"]] as const;
const PAID_TEXT: Record<PaidBy, string> = { cash: "Paid in cash", upi: "Paid by UPI", bank: "Paid by bank transfer", cheque: "Paid by cheque" };
const EMPTY = { name: "", phone: "", email: "", minutes: "60", pay: "" };

/** Everything to book for a caller, in the order you would ask them. The stub fills in as you go: an outline while they still have to pay, maroon once you have the money, like the bookings behind it. */
function AddBooking({ event, slots, tickets, gst, booked, act, onClose }: Shop & { act: Act; onClose: () => void }) {
  const fresh = () => Object.fromEntries(tickets.map((t) => [t.id, { count: tickets.length === 1 ? "1" : "", price: String(t.price / 100) }]));
  const [f, setF] = useState(EMPTY);
  const [slot, setSlot] = useState(slots[0]?.id ?? "");
  const [want, setWant] = useState(fresh);
  const [[wrong, at], setBad] = useState<[text: string, at: string]>(["", ""]); // `at` is the name of the box to fix
  const setWrong = (text: string, at = "") => setBad([text, at]);
  const form = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ total: number; url: string } | null>(null);
  const [copied, setCopied] = useState<"" | "yes" | "no">("");
  const after = useRef<HTMLDivElement>(null);
  useEffect(() => { (done ? after.current : form.current?.querySelector("input"))?.focus(); }, [done]); // the browser would start on the close button
  const put = (part: Partial<typeof f>) => { setF({ ...f, ...part }); setWrong(""); };
  const name = f.name.trim(), email = f.email.trim(), phone = f.phone.trim();

  const lines = tickets.map((type) => ({ type, count: Number(want[type.id].count || 0), price: paise(want[type.id].price) })).filter((l) => l.count !== 0);
  const { total, gst: tax } = phoneSums(lines.map((l) => ({ ...l, price: l.price ?? 0 })), gst);
  const free = lines.length > 0 && total === 0;
  const link = !free && f.pay === "link";

  const twice = sameGuest(booked, phone, email);
  const has = twice.map((x) => `${x.name}: ${ticketsText(x.tickets)}${slots.length > 1 ? ` on ${formatDate(x.startsAt)}` : ""}, ${x.paid ? "booked" : "waiting to pay"}.`);

  const problem = (): [text: string, at: string] | null => {
    if (!name) return ["Enter their name.", "name"];
    if (!phoneOk(phone)) return ["Enter a full phone number.", "phone"];
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return ["Enter a full email address. Their tickets go there.", "email"];
    if (!lines.length) return ["Enter how many tickets they want.", `count-${tickets[0]?.id}`];
    const odd = lines.find((l) => !Number.isInteger(l.count) || l.count < 1 || l.count > 1000);
    if (odd) return ["Enter how many tickets as a whole number.", `count-${odd.type.id}`];
    const unpriced = lines.find((l) => l.price === null);
    if (unpriced) return ["Enter each price in rupees, or 0 if it is free.", `price-${unpriced.type.id}`];
    return !free && !f.pay ? ["Choose how they are paying.", "pay"] : null;
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const bad = problem();
    if (bad) {
      setBad(bad);
      return form.current?.querySelector<HTMLInputElement>(`[name="${bad[1]}"]`)?.focus();
    }
    if (twice.length && !(await sure(`This guest already has a booking\n${has.join(" ")} Add another only if they want more tickets.`, "Add another booking"))) return;
    setBusy(true);
    const { error, ok } = await act({
      do: "paid", id: "", contactName: name, contactPhone: phone, contactEmail: email, slotId: slot, payMinutes: Number(f.minutes),
      items: lines.map((l) => ({ ticketTypeId: l.type.id, quantity: l.count, unitPriceMinor: l.price! })),
      collect: !free && !link, paidBy: free || link ? null : (f.pay as PaidBy),
    });
    setBusy(false);
    if (error) return setWrong(error);
    setDone({ total, url: link && ok && ok !== "Saved." ? ok : "" });
  };

  const day = slots.find((s) => s.id === slot)?.startsAt.toISOString();
  const paid = free || (!!f.pay && !link);
  const state = free ? "Nothing to pay" : link ? `Held for ${HOLDS.find(([v]) => v === f.minutes)![1]} while they pay` : f.pay ? PAID_TEXT[f.pay as PaidBy] : "Not paid yet";
  const slip = (foot?: ReactNode) => (
    <div className={styles.slip} data-paid={paid ? "" : undefined}>
      <div className={styles.what}>
        <h3>{event}</h3>
        {day && <p>{formatDate(day)}<br />{formatTime(day)}</p>}
      </div>
      <div className={styles.who}>
        <strong data-none={name ? undefined : ""}>{name || "Guest’s name"}</strong>
        <ul>{lines.length ? lines.map((l) => <li key={l.type.id}><span>{l.count} {l.type.name}</span><span>{l.price ? formatInr(l.price * l.count) : "Free"}</span></li>) : <li data-none="">No tickets yet</li>}
          {tax > 0 && <li><span>{gst.gstMode === "include" ? "GST in the price" : "GST"}</span><span>{formatInr(tax)}</span></li>}</ul>
      </div>
      <div className={styles.due}>
        <p role="status"><span>{state}</span><strong>{free ? "Free" : formatInr(total)}</strong></p>
        {foot}
      </div>
    </div>
  );
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(done!.url);
      setCopied("yes");
    } catch {
      after.current?.querySelector("input")?.select();
      setCopied("no");
    }
  };

  if (done) return (
    <Box title={done.url ? `Tickets held for ${name}` : `${name} is booked`} wide onClose={onClose}>
      <div className={styles.add}>
        <div ref={after} tabIndex={-1} className={styles.ask}>
          <p className={styles.said}>{done.url ? `We emailed ${email} a link to pay ${formatInr(done.total)}. Their tickets are sent once they pay.` : `Their tickets were emailed to ${email}.`}</p>
          {done.url && <div className={styles.copy}>
            <Field label="Payment link" value={done.url} set={() => {}} readOnly />
            <button type="button" onClick={copy}>{copied === "yes" ? "Copied" : "Copy link"}</button>
            <p role="status">{copied === "no" && "Your browser blocked copying. The link is selected, so copy it from there."}</p>
          </div>}
          <div className={styles.next}>
            {done.url && <a className="btn solid sm" href={whatsapp(phone, payText(name, event, done.total, done.url))} target="_blank" rel="noreferrer">Send on WhatsApp</a>}
            <button type="button" className={`btn ${done.url ? "outline" : "solid"} sm`} onClick={() => { setF(EMPTY); setWant(fresh()); setDone(null); setCopied(""); }}>Add another</button>
          </div>
        </div>
        {slip()}
      </div>
    </Box>
  );

  return (
    <Box title="Add booking" wide onClose={onClose}>
      <form ref={form} className={styles.add} noValidate onSubmit={submit}>
        <div className={styles.ask}>
          <Field label="Name" name="name" aria-invalid={at === "name"} value={f.name} set={(v) => put({ name: v })} />
          <div className={styles.pair}>
            <Field label="Phone" name="phone" type="tel" aria-invalid={at === "phone"} value={f.phone} set={(v) => put({ phone: v })} />
            <Field label="Email" name="email" type="email" aria-invalid={at === "email"} value={f.email} set={(v) => put({ email: v })} />
          </div>
          <div role="status">{twice.length > 0 && <div className={styles.twice}><strong>This guest already has a booking</strong><ul>{twice.map((x, i) => <li key={x.key}>{has[i]}</li>)}</ul><p>Add another only if they want more tickets.</p></div>}</div>
          {slots.length > 1 && <Select label="Date" value={slot} set={setSlot} options={slots.map((s) => [s.id, formatDate(s.startsAt.toISOString())])} />}
          <fieldset className={styles.group}>
            <legend>Tickets</legend>
            <ul className={styles.tickets}>
              {tickets.map((t) => {
                const set = (part: Partial<{ count: string; price: string }>) => { setWant({ ...want, [t.id]: { ...want[t.id], ...part } }); setWrong(""); };
                const count = Math.floor(Number(want[t.id].count)) || 0;
                const usual = String(t.price / 100);
                return (
                  <li key={t.id} data-on={count > 0 ? "" : undefined}>
                    <span className={styles.type}><strong>{t.name}</strong><small>{want[t.id].price.trim() === usual ? "Usual price" : <button type="button" onClick={() => set({ price: usual })}>Usually {t.price ? formatInr(t.price) : "free"}</button>}</small></span>
                    <label className={styles.price}><span aria-hidden="true">₹</span><input name={`price-${t.id}`} aria-invalid={at === `price-${t.id}`} inputMode="decimal" autoComplete="off" aria-label={`Price of each ${t.name} in rupees`} value={want[t.id].price} onChange={(e) => set({ price: e.target.value })} /><span aria-hidden="true">each</span></label>
                    <span className={styles.count}>
                      <button type="button" aria-label={`One less ${t.name}`} disabled={count < 1} onClick={() => set({ count: count > 1 ? String(count - 1) : "" })}>−</button>
                      <input name={`count-${t.id}`} aria-invalid={at === `count-${t.id}`} type="number" min={0} max={1000} inputMode="numeric" placeholder="0" aria-label={`How many ${t.name}`} value={want[t.id].count} onChange={(e) => set({ count: e.target.value })} />
                      <button type="button" aria-label={`One more ${t.name}`} disabled={count >= 1000} onClick={() => set({ count: String(count + 1) })}>+</button>
                    </span>
                  </li>
                );
              })}
            </ul>
          </fieldset>
          {!free && (
            <fieldset className={styles.group}>
              <legend>How are they paying?</legend>
              <div className={styles.link}>
                <label><input type="radio" name="pay" value="link" checked={link} onChange={() => put({ pay: "link" })} /><strong>Send a payment link</strong><small>We hold their tickets for the time you choose. If they don&apos;t pay by then, the tickets go back on sale.</small></label>
                {link && <Select label="Hold for" value={f.minutes} set={(minutes) => put({ minutes })} options={HOLDS.map(([v, t]) => [v, t])} />}
              </div>
              <p className={b.note}>Or, if you already have the money, choose how they paid.</p>
              <Ways value={f.pay} set={(pay) => put({ pay })} />
            </fieldset>
          )}
        </div>

        {slip(<>
          <div role="alert">{wrong && <p className={styles.fix}>{wrong}</p>}</div>
          <button type="submit" className="btn solid" disabled={busy}>{busy ? "Saving…" : link ? "Hold and send link" : "Book and email tickets"}</button>
        </>)}
      </form>
    </Box>
  );
}
