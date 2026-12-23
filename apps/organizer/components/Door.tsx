"use client";

import { useState } from "react";
import admin from "@tavaro/ui/admin.module.css";
import { sure } from "@tavaro/ui/sure";
import { downloadCsv } from "@/lib/csv";
import * as G from "@/lib/guests";
import { dayName, repeats, startAt, startOf, whenText } from "@/lib/dates";
import * as T from "@/lib/tickets";
import { DatePick, doorDate } from "./EventDates";
import type { Page } from "./GuestPages";
import { fileName, Head, Said, Sample } from "./GuestPages";
import { usePages } from "./Pages";
import { Check, Field, Select } from "./TicketsStep";
import b from "./builder.module.css";
import dash from "./dashboard.module.css";
import opt from "./options.module.css";
import tix from "./tickets.module.css";
import styles from "./guests.module.css";

const LISTS = "lists";
const groupOf = (p: G.Person) => (p.list ? LISTS : p.ticket);

/* ---------- The list to print ---------- */

const SORT: [string, string][] = [["first", "First name"], ["last", "Last name"], ["ticket", "Ticket"], ["new", "Booked last"]];

export function DoorList({ d, onChange }: Page) {
  const [now] = useState(T.indiaNow);
  const [sort, setSort] = useState("first");
  const [off, setOff] = useState<string[]>([]);
  const [phone, setPhone] = useState(false);
  const [on, setOn] = useState(() => doorDate(d, now)); // one list for each date
  const everyone = G.door(d, now, on);
  const groups: [string, string][] = [...d.setup.tickets.map((t): [string, string] => [t.id, t.name]), ...(d.guests.lists.length ? [[LISTS, "Guest lists"] as [string, string]] : [])];
  const list = everyone.filter((p) => !off.includes(groupOf(p))); // door() is already in first-name order
  if (sort === "last") list.sort((x, y) => G.lastName(x.name).localeCompare(G.lastName(y.name)));
  if (sort === "ticket") list.sort((x, y) => x.what.replace(/^\d+ /, "").localeCompare(y.what.replace(/^\d+ /, "")));
  if (sort === "new") list.sort((x, y) => y.at.localeCompare(x.at));
  const { from, to, pager } = usePages().cut(list.length);
  const people = list.reduce((n, p) => n + p.people, 0);
  const save = () => downloadCsv(fileName(d, on ? `attendees-${on}` : "attendees"), [["Name", "Email", "Phone", "Ticket or list", "People", "Booking", "To pay (INR)", "Arrived"], ...list.map((p) => [p.name, p.email, p.phone, p.what, p.people, p.code || "Guest list", p.owes, p.arrived])]);
  return (
    <div className={b.main}>
      <Head title="Attendee list" text="A list for the door, in case the internet is down. Print it, or save it as a PDF." />
      <Sample d={d} onChange={onChange} />
      <section className={`${b.card} no-print`}>
        <h2>What goes on it?</h2>
        <div className={`${b.grid2} ${styles.settings}`}>
          <DatePick d={d} value={on} set={setOn} />
          <Select label="In order of" value={sort} set={setSort} options={SORT} />
          <fieldset className={tix.radios}><legend>Include</legend>
            {groups.map(([id, name]) => <Check key={id} label={name} on={!off.includes(id)} set={(on) => setOff(on ? off.filter((x) => x !== id) : [...off, id])} />)}
            <Check label="Phone numbers" hint="Leave off if the paper could be seen by others" on={phone} set={setPhone} />
          </fieldset>
        </div>
        <span className={tix.actions}><button type="button" className="btn solid sm" disabled={!list.length} onClick={() => window.print()}>Print or save as PDF</button><button type="button" className="btn outline sm" disabled={!list.length} onClick={save}>Download spreadsheet</button></span>
      </section>
      {list.length ? (
        <section className={styles.sheet} data-rows="">
          <h2>{d.title.trim() || "Untitled event"}</h2>
          <p>{on ? T.showTime(startAt(d, on)) : whenText(d, now)}. {people} {people === 1 ? "person" : "people"}{d.pub.sample && ", sample bookings"}.</p>
          <div className={`${admin.panel} ${dash.flat}`}><table className={`${admin.table} ${admin.stack}`}>
            <thead><tr><th>Name</th><th>Ticket or list</th><th className={admin.num}>People</th><th>Booking</th><th>Arrived</th></tr></thead>
            <tbody>{list.map((p, i) => (
              <tr key={p.key} data-other={i < from || i >= to ? "" : undefined}><td>{p.name}{phone && p.phone && <small>{p.phone}</small>}</td><td data-label="Ticket or list"><span>{p.what}</span></td><td data-label="People" className={admin.num}>{p.people}</td><td data-label="Booking"><span>{p.code || "Guest list"}{p.owes > 0 && <small>Owes {T.rupees(p.owes)}</small>}</span></td><td data-label="Arrived">{p.arrived ? `${p.arrived} of ${p.people}` : <span className={styles.square} aria-label="Not yet" role="img" />}</td></tr>
            ))}</tbody>
          </table></div>
          {pager}
        </section>
      ) : <p className={opt.empty}>{everyone.length ? "Nothing is included. Tick a ticket above." : on ? `Nobody is coming on ${dayName(on)} yet.` : "No attendees yet."}</p>}
    </div>
  );
}

/* ---------- Check-in ---------- */

export function CheckIn({ d, onChange, onGo }: Page) {
  const [now, setNow] = useState(T.indiaNow);
  const [q, setQ] = useState("");
  const [group, setGroup] = useState("");
  const [state, setState] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const { cut, first } = usePages();
  const [said, setSaid] = useState("");
  const [on, setOn] = useState(() => doorDate(d, now));
  const everyone = G.door(d, now, on);
  const total = everyone.reduce((n, p) => n + p.people, 0);
  const here = everyone.reduce((n, p) => n + p.arrived, 0);
  const share = total ? Math.round((here / total) * 100) : 0;
  const look = q.trim().toLowerCase();
  const found = everyone.filter((p) => (!group || groupOf(p) === group) && (!state || (state === "in" ? p.arrived > 0 : p.arrived < p.people)) && [p.name, p.email, p.phone, p.code, p.what].some((x) => x.toLowerCase().includes(look)));
  const { from, to, pager } = cut(found.length);
  const shown = found.slice(from, to);
  const open = (p: G.Person) => p.arrived < p.people;
  const chosen = found.filter((p) => picked.includes(p.key) && open(p));
  const able = shown.filter((p) => open(p) && !p.owes);
  const all = able.length > 0 && able.every((p) => picked.includes(p.key));
  const start = on ? startAt(d, on) : startOf(d, now);

  const letIn = async (who: G.Person[], n: number) => {
    const owing = who.filter((p) => p.owes);
    if (owing.length && !(await sure(`Have you taken the money?\n${owing.map((p) => `${p.name} owes ${T.rupees(p.owes)}`).join(", ")}. This marks it as paid and lets them in.`, "Yes, let them in"))) return;
    const time = T.indiaNow();
    setNow(time);
    const o = d.options.offline;
    onChange({ guests: { ...d.guests, arrived: G.letIn(d.guests.arrived, who, n, time) }, ...(owing.length && { options: { ...d.options, offline: { ...o, paid: { ...o.paid, ...Object.fromEntries(owing.map((p) => [p.code, time])) } } } }) });
    setPicked([]);
    const count = who.reduce((c, p) => c + Math.min(n, p.people - p.arrived), 0);
    setSaid(who.length === 1 ? `${who[0].name} is in${who[0].people > 1 ? `, ${who[0].arrived + count} of ${who[0].people}` : ""}.` : `${count} people are in.`);
  };
  const undo = (p: G.Person) => { onChange({ guests: { ...d.guests, arrived: Object.fromEntries(Object.entries(d.guests.arrived).filter(([k]) => k !== p.key)) } }); setSaid(`${p.name} is marked as not here.`); };
  const reset = (f: () => void) => { f(); first(); };

  return (
    <div className={b.main}>
      <Head title="Check-in" text="Find people by name, email or booking number and let them in. To scan QR codes, your door team uses the Tavaro scanner app." />
      <Sample d={d} onChange={onChange} />
      {repeats(d) && <div className={styles.date}><DatePick d={d} label="Date you are checking in" value={on} set={(v) => reset(() => { setOn(v); setPicked([]); setSaid(""); })} /></div>}
      <section className={`${b.card} ${styles.progress}`} aria-label="Arrivals">
        <p><strong>{here}</strong> of {total} people are in</p>
        <span role="progressbar" aria-label="People in" aria-valuenow={share} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${share}%` }} /></span>
        <p>{total - here} still to come</p>
      </section>
      {start > now && <p className={b.note}>{on ? "This date" : "The event"} starts {T.showTime(start)}. You can try check-in now and undo it afterwards.</p>}
      <Said text={said} />
      <div className={styles.find} data-three="" data-rows="">
        <Field label="Search name, email or booking" value={q} set={(v) => reset(() => setQ(v))} />
        <Select label="Ticket" value={group} set={(v) => reset(() => setGroup(v))} options={[["", "All tickets"], ...d.setup.tickets.map((t) => [t.id, t.name]), [LISTS, "Guest lists"]]} />
        <Select label="Arrival" value={state} set={(v) => reset(() => setState(v))} options={[["", "Everyone"], ["out", "Not all here yet"], ["in", "Arrived"]]} />
      </div>
      {able.length > 0 && (
        <div className={styles.pick}>
          <Check label="Choose all on this page" hint={shown.some((p) => p.owes) ? "Except people who still owe money" : undefined} on={all} set={(on) => setPicked(on ? [...new Set([...picked, ...able.map((p) => p.key)])] : picked.filter((k) => !able.some((p) => p.key === k)))} />
          <button type="button" className="btn outline sm" disabled={!chosen.length} onClick={() => letIn(chosen, Infinity)}>{chosen.length ? `Check in ${chosen.reduce((n, p) => n + p.people - p.arrived, 0)} people` : "Check in"}</button>
        </div>
      )}
      {shown.length ? (
        <div className={`${admin.panel} ${dash.flat}`}><table className={`${admin.table} ${admin.stack}`}>
          <thead><tr><th>Guest</th><th>Ticket or list</th><th>Booking</th><th>Arrived</th></tr></thead>
          <tbody>{shown.map((p) => {
            const left = p.people - p.arrived;
            return (
              <tr key={p.key} data-in={left ? undefined : ""}>
                <td><label className={styles.tick}><input type="checkbox" aria-label={`Choose ${p.name}, ${p.what}`} disabled={!left} checked={picked.includes(p.key) && left > 0} onChange={(e) => setPicked(e.target.checked ? [...picked, p.key] : picked.filter((k) => k !== p.key))} /><span>{p.name}<small className={dash.mail}>{p.email}</small></span></label></td>
                <td data-label="Ticket or list"><span>{p.what}</span></td>
                <td data-label="Booking"><span>{p.code || "Guest list"}{p.owes > 0 && <small className={styles.owes}>Owes {T.rupees(p.owes)}</small>}</span></td>
                <td data-label="Arrived" className={styles.one}><span className={opt.status}><span>{p.arrived ? (left ? `${p.arrived} of ${p.people}` : p.people > 1 ? `All ${p.people}` : "Yes") : p.people > 1 ? `0 of ${p.people}` : "Not yet"}{p.arrived > 0 && <small>{T.showTime(p.arrivedAt)}</small>}</span>
                  <span className={tix.actions}>
                    {left > 0 && <button type="button" className={tix.link} aria-label={`Check in ${p.name}, ${left} ${left === 1 ? "person" : "people"}`} onClick={() => letIn([p], Infinity)}>{left > 1 ? `Check in ${left}` : "Check in"}</button>}
                    {left > 1 && <button type="button" className={tix.link} aria-label={`Check in one of ${p.name}'s group`} onClick={() => letIn([p], 1)}>Just one</button>}
                    {p.arrived > 0 && <button type="button" className={tix.link} aria-label={`Undo ${p.name}'s check-in`} onClick={() => undo(p)}>Undo</button>}
                  </span></span></td>
              </tr>
            );
          })}</tbody>
        </table></div>
      ) : <p className={opt.empty}>{everyone.length ? "Nobody matches that." : on ? `Nobody is coming on ${dayName(on)} yet.` : "No attendees yet."}</p>}
      {pager}
      <p className={b.note}>No ticket? <button type="button" className={tix.link} onClick={() => onGo("guests", "add")}>Add a guest</button></p>
    </div>
  );
}
