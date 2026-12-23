"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import admin from "@tavaro/ui/admin.module.css";
import { sure } from "@tavaro/ui/sure";
import { downloadCsv } from "@/lib/csv";
import * as G from "@/lib/guests";
import { okEmail, sampleAnswers } from "@/lib/options";
import * as P from "@/lib/publish";
import { slug } from "@/lib/sales";
import { comingDates, dayName, repeats } from "@/lib/dates";
import * as T from "@/lib/tickets";
import { CheckIn, DoorList } from "./Door";
import type { Draft } from "./EventBuilder";
import { GuestEmails } from "./GuestEmails";
import { GuestLists } from "./GuestLists";
import { DatePick, doorDate } from "./EventDates";
import { usePages } from "./Pages";
import { Check, Field, Icon, Select, Switch } from "./TicketsStep";
import b from "./builder.module.css";
import one from "./bookings.module.css";
import dash from "./dashboard.module.css";
import opt from "./options.module.css";
import tix from "./tickets.module.css";
import styles from "./guests.module.css";

export type Page = { d: Draft; onChange: (part: Partial<Draft>) => void; onGo: (step: P.Step, tab?: string) => void };

export function GuestPages({ tab, ...page }: Page & { tab: string }) {
  const { d, onGo } = page;
  const [now] = useState(T.indiaNow);
  if (P.stateOf(d.pub, now) === "draft") return <NotLive title="Guests" text="Bookings, guest lists and check-in open once it is published." onGo={onGo} />;
  const View = tab === "add" ? AddGuest : tab === "lists" ? GuestLists : tab === "emails" ? GuestEmails : tab === "attendees" ? DoorList : tab === "checkin" ? CheckIn : Bookings;
  return <View key={tab} {...page} />;
}

export const NotLive = ({ title, text, onGo }: { title: string; text: string; onGo: Page["onGo"] }) => <div className={b.main}><h1 className="display-3">{title}</h1><section className={tix.blank}><h2>Publish the event first</h2><p>{text}</p><button type="button" className="btn solid sm" onClick={() => onGo("publish")}>Go to Publish</button></section></div>;
export const Head = ({ title, text, children }: { title: string; text: string; children?: ReactNode }) => <div className={`${b.topbar} no-print`}><div className={`${opt.head} ${styles.head}`}><h1 className="display-3">{title}</h1><p>{text}</p></div>{children && <div>{children}</div>}</div>;
export const Said = ({ text }: { text: string }) => <p className={`${tix.said} ${styles.said} no-print`} role="status" data-on={text ? "" : undefined}>{text}</p>;
export const Problem = ({ text }: { text?: string | false }) => (text ? <p className={opt.warn}>{text}</p> : null);
/** The switch for made-up bookings, wherever they are listed. */
export const Sample = ({ d, onChange }: Pick<Page, "d" | "onChange">) => <div className={`${dash.sample} ${styles.sample} no-print`}><Switch label={d.pub.sample ? "Showing sample bookings, not real ones" : "Sample bookings are off"} on={d.pub.sample} set={(sample) => onChange({ pub: { ...d.pub, sample } })} /></div>;
export const fileName = (d: Draft, what: string) => `${slug(d.title) || "event"}-${what}.csv`;

/* ---------- Bookings ---------- */

const TYPES: [G.Look["type"], string][] = [["all", "All bookings"], ["online", "Booked online"], ["offline", "Paying offline"], ["added", "Added by you"], ["over", "Refunded, cancelled or out of time"]];
const DAYS: [string, string][] = [["", "Since sales started"], ["1", "Today"], ["7", "Last 7 days"], ["30", "Last 30 days"]];
const SORTS: [G.Look["sort"], string][] = [["new", "Newest first"], ["old", "Oldest first"], ["name", "Name"], ["most", "Highest total"]];
export const money = (r: G.Row) => (r.total ? T.rupees(r.total) : "Free");
export const what = (r: G.Row) => [...r.lines, ...r.extras].map((l) => `${l.count} ${l.name}`).join(", ");

function Bookings({ d, onChange, onGo }: Page) {
  const [now] = useState(T.indiaNow);
  const [f, setF] = useState<G.Look>({ q: "", type: "all", days: "", sort: "new" });
  const { cut, first } = usePages();
  const [picked, setPicked] = useState<string[]>([]);
  const [open, setOpen] = useState("");
  const [said, setSaid] = useState("");
  const rows = G.bookings(d, now);
  const found = G.findRows(rows, f, now);
  const { from, to, pager } = cut(found.length);
  const shown = found.slice(from, to);
  const kept = found.filter(G.holds);
  const chosen = found.filter((r) => picked.includes(r.code) && G.canUndo(r)); // a filter also drops what it hides, so nothing unseen is refunded
  const able = shown.filter(G.canUndo);
  const all = able.length > 0 && able.every((r) => picked.includes(r.code));
  const row = rows.find((r) => r.code === open);
  const look = (part: Partial<G.Look>) => { setF({ ...f, ...part }); first(); };

  const undo = async (list: G.Row[]) => {
    const came = G.door(d, now).filter((p) => p.arrived && list.some((r) => r.code === p.code)).length;
    if (!(await sure(G.undoText(list, came), G.adds(list, "online") ? "Refund" : list.length === 1 ? "Cancel booking" : "Cancel bookings", true))) return;
    onChange({ pub: G.refund(d.pub, list.map((r) => r.code), T.indiaNow()) });
    setPicked([]);
    setOpen("");
    setSaid(`${G.undone(list)} The tickets are back on sale.`);
  };
  const save = () => downloadCsv(fileName(d, "bookings"), [["Booking", "Booked on", ...(repeats(d) ? ["Event date"] : []), "Name", "Email", "Phone", "Tickets", "Ticket type", "People", "Total (INR)", "Status", "Payment"], ...found.map((r) => [r.code, T.showTime(r.at), ...(repeats(d) ? [r.on] : []), r.name, r.email, r.phone, G.countOf(r), r.lines.map((l) => l.name).join(", "), G.peopleOf(r), r.total, G.STATUS[r.status], r.pay])]);

  return (
    <div className={b.main}>
      <Head title="Bookings" text="Every booking for this event, and how it was paid."><button type="button" className="btn outline sm" onClick={() => onGo("guests", "add")}>Add a guest</button></Head>
      <Sample d={d} onChange={onChange} />
      <Said text={said} />
      <div className={`${styles.find} no-print`}>
        <Field label="Search booking, name, email or phone" value={f.q} set={(q) => look({ q })} />
        <Select label="Show" value={f.type} set={(v) => look({ type: v as G.Look["type"] })} options={TYPES} />
        <DatePick d={d} label="Event date" all="Every date" value={f.on ?? ""} set={(on) => look({ on })} />
        <Select label="Booked" value={f.days} set={(days) => look({ days })} options={DAYS} />
        <Select label="Order" value={f.sort} set={(v) => look({ sort: v as G.Look["sort"] })} options={SORTS} />
      </div>
      <h2 className="paper-only">{d.title.trim() || "Untitled event"}: Bookings{f.on && `, ${dayName(f.on)}`}</h2>
      <div className={styles.bar} data-rows="">
        <p><strong>{kept.length}</strong> {kept.length === 1 ? "booking" : "bookings"}, <strong>{kept.reduce((n, r) => n + G.peopleOf(r), 0)}</strong> people, <strong>{T.rupees(kept.reduce((n, r) => n + r.total, 0))}</strong>{found.length > kept.length && <span>. Another {found.length - kept.length} refunded, cancelled or out of time</span>}</p>
        <span className={`${tix.actions} no-print`}>
          <button type="button" className={tix.link} disabled={!found.length} onClick={save}>Download</button>
          <button type="button" className={tix.link} disabled={!found.length} onClick={() => window.print()}>Print this page</button>
        </span>
      </div>
      {able.length > 0 && (
        <div className={`${styles.pick} no-print`}>
          <Check label="Choose all on this page" on={all} set={(on) => setPicked(on ? [...new Set([...picked, ...able.map((r) => r.code)])] : picked.filter((c) => !able.some((r) => r.code === c)))} />
          <button type="button" className="btn outline sm" disabled={!chosen.length} onClick={() => undo(chosen)}>{chosen.length ? `Refund or cancel ${chosen.length}` : "Refund or cancel"}</button>
        </div>
      )}
      {shown.length ? (
        <div className={`${admin.panel} ${dash.flat} ${styles.sheet}`}><table className={`${admin.table} ${admin.stack}`}>
          <thead><tr><th>Guest</th><th>Booking</th><th>Tickets</th><th className={admin.num}>Total</th><th>Status</th></tr></thead>
          <tbody>{shown.map((r) => (
            <tr key={r.code}>
              <td><label className={styles.tick}><input type="checkbox" className="no-print" aria-label={`Choose ${r.code}`} disabled={!G.canUndo(r)} checked={picked.includes(r.code) && G.canUndo(r)} onChange={(e) => setPicked(e.target.checked ? [...picked, r.code] : picked.filter((c) => c !== r.code))} /><span>{r.name}</span></label></td>
              <td data-label="Booking"><span>{r.code}<small>{T.showTime(r.at)}</small></span></td>
              <td data-label="Tickets"><span>{what(r)}{r.on && <small>For {dayName(r.on)}</small>}</span></td>
              <td data-label="Total" className={admin.num}>{money(r)}</td>
              <td data-label="Status"><span>{G.STATUS[r.status]}<small>{r.pay}</small><button type="button" className={`${tix.link} no-print`} aria-label={`Open ${r.code}`} onClick={() => setOpen(r.code)}>Open</button></span></td>
            </tr>
          ))}</tbody>
        </table></div>
      ) : <p className={opt.empty}>{rows.length ? "No booking matches that." : "No bookings yet. Share the event link, or add a guest yourself."}</p>}
      {pager}
      {row && <One key={row.code} r={row} d={d} now={now} sent={d.guests.sent[row.code]} onClose={() => setOpen("")} onUndo={() => undo([row])}
        onSend={() => { onChange({ guests: { ...d.guests, sent: { ...d.guests.sent, [row.code]: T.indiaNow() } } }); setOpen(""); setSaid(sentText(row)); }}
        onSave={(x) => { onChange({ guests: { ...d.guests, edits: { ...d.guests.edits, [row.code]: x } } }); setOpen(""); setSaid(changedText(row.code, x.name)); }}>
        {row.kind === "offline" && <button type="button" className={tix.link} onClick={() => onGo("offline", "bookings")}>Payment</button>}
      </One>}
    </div>
  );
}

export const sentText = (r: G.Row) => `Marked as sent to ${r.email}. This is a trial, so no email went out.`;
export const changedText = (code: string, name: string) => `${code} now belongs to ${name}. Once emails are connected, they will get the ticket.`;

/** One booking. Without `d` it belongs to an event that isn't kept in this browser, so there are no answers or arrivals. */
export function One({ r, d, now, event, sent, onClose, onUndo, onSave, onSend, children }: { r: G.Row; d: Draft | null; now: string; event?: string; sent?: string; onClose: () => void; onUndo: () => void; onSave: (x: { name: string; email: string }) => void; onSend: () => void; children?: ReactNode }) {
  const [f, setF] = useState<{ name: string; email: string } | null>(null);
  const asked = d?.options.form.questions ?? [];
  const answers = d && r.kind === "online" ? sampleAnswers(d, now).filter((a) => a.code === r.code) : [];
  const came = d && G.door(d, now).filter((p) => p.code === r.code).reduce((n, p) => n + p.arrived, 0);
  const ok = !!f && !!f.name.trim() && okEmail(f.email);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className={one.ticket} onClose={onClose} aria-labelledby="one-title">
      <header>
        <button type="button" className={tix.close} aria-label="Close" onClick={() => ref.current?.close()}><Icon of="close" /></button>
        <p>{event ?? (d?.title.trim() || "Untitled event")}</p>
        <h2 id="one-title">{r.name}</h2>
        <p>{what(r)}</p>
        <div><strong>{money(r)}</strong><span>{G.STATUS[r.status]}<br />{r.code}</span></div>
      </header>
      <div className={one.under}>
        {f ? (
          <form className={styles.form} noValidate onSubmit={(e) => { e.preventDefault(); if (ok) onSave({ name: f.name.trim(), email: f.email.trim() }); }}>
            <Field label="Name" value={f.name} max={100} set={(name) => setF({ ...f, name })} />
            <Field label="Email" value={f.email} set={(email) => setF({ ...f, email })} />
            <Problem text={!ok && "Enter a name and a full email address."} />
            <span className={tix.actions}><button type="submit" className="btn solid sm" disabled={!ok}>Save</button><button type="button" className={tix.link} onClick={() => setF(null)}>Go back</button></span>
          </form>
        ) : (
          <>
            <dl>
              {came !== null && G.holds(r) && <div><dt>Arrived</dt><dd><Dots people={G.peopleOf(r)} came={came} />{came} of {G.peopleOf(r)}</dd></div>}
              {r.on && <div><dt>Coming on</dt><dd>{dayName(r.on)}</dd></div>}
              <div><dt>Email</dt><dd>{r.email ? <a href={`mailto:${r.email}`}>{r.email}</a> : "None"}</dd></div>
              <div><dt>Phone</dt><dd>{r.phone ? <a href={`tel:${r.phone}`}>{r.phone}</a> : "None"}</dd></div>
              <div><dt>Booked</dt><dd>{T.showTime(r.at)}</dd></div>
              <div><dt>Payment</dt><dd>{r.pay}</dd></div>
              {[...r.lines, ...r.extras].map((l, i) => <div key={i}><dt>{l.name}</dt><dd>{l.count} at {l.price ? T.rupees(l.price) : "no charge"}</dd></div>)}
              {sent && <div><dt>Tickets sent again</dt><dd>{T.showTime(sent)}</dd></div>}
              {answers.slice(0, 1).flatMap((a) => asked.map((q, i) => a.values[i] !== null && <div key={q.id}><dt>{q.text}</dt><dd>{a.values[i] || "Not answered"}</dd></div>))}
            </dl>
            {answers.length > 1 && <p className={b.note}>Answers are from the first guest. The rest are under Order form.</p>}
            <div className={one.todo}>
              {G.ticketed(r) && r.email && <button type="button" className={tix.link} onClick={onSend}>Send tickets again</button>}
              {G.holds(r) && <button type="button" className={tix.link} onClick={() => setF({ name: r.name, email: r.email })}>Change guest</button>}
              {children}
              {G.canUndo(r) && <button type="button" className={`${tix.link} ${one.undo}`} onClick={onUndo}>{r.kind === "online" && r.total ? "Refund" : "Cancel booking"}</button>}
            </div>
            {G.ticketed(r) && !r.email && <p className={b.note}>Add an email with Change guest to send the tickets again.</p>}
          </>
        )}
      </div>
    </dialog>
  );
}

/** One dot for each person, filled in as they walk through the door. */
export const Dots = ({ people, came }: { people: number; came: number }) => (people <= 10 ? <span className={one.dots} aria-hidden="true">{Array.from({ length: people }, (_, i) => <i key={i} data-in={i < came ? "" : undefined} />)}</span> : null);

/* ---------- Add a guest ---------- */

function AddGuest({ d, onChange, onGo }: Page) {
  const [now, setNow] = useState(T.indiaNow);
  const [f, setF] = useState<G.AddForm>(() => ({ ...G.EMPTY_ADD, on: doorDate(d, now) }));
  const [tried, setTried] = useState(false);
  const [said, setSaid] = useState("");
  const set = (part: Partial<G.AddForm>) => setF({ ...f, ...part });
  const bad = G.checkAdd(f, d, now);
  const left = G.leftOf(d, now, f.on);
  const total = G.linesOf(f, d).reduce((n, l) => n + l.count * l.price, 0) || 0;
  const submit = () => {
    setTried(true);
    if (Object.keys(bad).length) return;
    const at = T.indiaNow();
    const x = G.toAdded(f, d, at);
    onChange({ guests: { ...d.guests, added: [...d.guests.added, x] } });
    setNow(at);
    setF({ ...G.EMPTY_ADD, on: f.on, pay: f.pay });
    setTried(false);
    setSaid(`${x.name} is added as ${x.code}. ${x.email ? "Once emails are connected, they will get the ticket." : `They have no email, so find them by name or ${x.code} at the door.`}`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  return (
    <div className={b.main}>
      <Head title="Add a guest" text="For free tickets, and for people who paid you directly." />
      <Said text={said} />
      {!d.setup.tickets.length ? <p className={opt.empty}>Add a ticket to the event first.</p> : (
        <form className={opt.stack} noValidate autoComplete="off" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <section className={b.card}>
            <h2>Who is coming?</h2>
            <div className={b.grid2}>
              <div><Field label="Name" value={f.name} max={100} set={(name) => set({ name })} /><Problem text={tried && bad.name} /></div>
              <div><Field label="Email (optional)" value={f.email} set={(email) => set({ email })} hint="Their ticket goes here." /><Problem text={tried && bad.email} /></div>
              <div><Field label="Phone (optional)" value={f.phone} set={(phone) => set({ phone })} /><Problem text={tried && bad.phone} /></div>
              <Select label="How did they pay?" value={f.pay} set={(v) => set({ pay: v as G.PayBy })} options={Object.entries(G.PAID_BY)} />
            </div>
          </section>
          <section className={b.card}>
            <h2>Tickets</h2>
            {repeats(d) && <div className={styles.date}><DatePick d={{ ...d, dates: comingDates(d, now) }} label="Which date are they coming?" value={f.on} set={(on) => set({ on })} /><Problem text={tried && bad.on} /></div>}
            <ul className={styles.rows}>{d.setup.tickets.map((t) => (
              <li key={t.id}>
                <span><strong>{t.name}</strong><small>{T.priceLabel(t)}, {left[t.id]} left</small></span>
                <Field label="How many" number value={f.counts[t.id] ?? ""} placeholder="0" set={(v) => set({ counts: { ...f.counts, [t.id]: v } })} />
                {t.kind !== "free" && <Field label="Paid for each, ₹" money disabled={f.pay === "free"} value={f.pay === "free" ? "0" : f.prices[t.id] ?? t.price} set={(v) => set({ prices: { ...f.prices, [t.id]: v } })} />}
              </li>
            ))}</ul>
            <p className={styles.total}>Total <strong>{T.rupees(total)}</strong></p>
            <Problem text={tried && bad.tickets} />
            <p className={b.note}>This uses up tickets on sale. Nothing is charged here, and this money isn&apos;t part of your payouts. For press or crew, use a <button type="button" className={tix.link} onClick={() => onGo("guests", "lists")}>guest list</button> instead.</p>
          </section>
          <div className={b.foot}><span role="alert">{tried && Object.keys(bad).length > 0 ? "Fix the messages above to add this guest." : ""}</span><button type="submit" className="btn solid sm">Add guest</button></div>
        </form>
      )}
    </div>
  );
}
