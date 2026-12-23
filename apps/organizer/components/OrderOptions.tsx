"use client";

import { useState } from "react";
import admin from "@tavaro/ui/admin.module.css";
import { sure } from "@tavaro/ui/sure";
import * as O from "@/lib/options";
import { repeats } from "@/lib/dates";
import * as P from "@/lib/publish";
import * as T from "@/lib/tickets";
import type { Draft } from "./EventBuilder";
import { Area, Check, Field, Radios, Switch } from "./TicketsStep";
import b from "./builder.module.css";
import tix from "./tickets.module.css";
import styles from "./options.module.css";

type Props = { d: Draft; onChange: (o: O.Options) => void };
const Head = ({ title, text }: { title: string; text: string }) => <div className={styles.head}><h1 className="display-3">{title}</h1><p>{text}</p></div>;
const Problem = ({ text }: { text?: string }) => (text ? <p className={styles.warn}>{text}</p> : null);

/* ---------- After booking: the page and the email ---------- */

export function Confirmation({ d, onChange }: Props) {
  const c = d.options.confirm;
  const [see, setSee] = useState<"page" | "email">("page");
  const [ticket, setTicket] = useState("");
  const set = (part: Partial<O.Options["confirm"]>) => onChange({ ...d.options, confirm: { ...c, ...part } });
  const shown = d.setup.tickets.find((t) => t.id === ticket) ?? d.setup.tickets[0];
  const extra = c.perTicket && shown ? c.byTicket[shown.id]?.trim() : "";
  const start = P.startOf(d);
  const where = d.where === "venue" ? d.place : d.where === "online" ? "Online" : "Place to be announced";
  return (
    <div className={b.main}>
      <Head title="Confirmation" text="What guests see and receive once they have booked." />
      <div className={styles.cols} data-even="">
        <div className={styles.stack}>
          <section className={b.card}>
            <h2>On the page</h2>
            <p className={`${b.note} ${b.hint}`}>Shown once, right after booking. Put anything they need later in the email too.</p>
            <div className={styles.space}><Area label="Message" value={c.page} max={500} set={(page) => { set({ page }); setSee("page"); }} placeholder="Thank you for booking. Keep your QR code ready at the gate." /></div>
          </section>
          <section className={b.card}>
            <h2>In the email</h2>
            <p className={`${b.note} ${b.hint}`}>Sent with the ticket. Say what to bring, where to park and when doors open.</p>
            <div className={styles.space}>
              <Area label="Message" value={c.email} max={1000} set={(email) => { set({ email }); setSee("email"); }} placeholder="Doors open at 6 pm. Please carry a photo ID." />
              <Field label="Replies go to" value={c.replyTo} set={(replyTo) => set({ replyTo })} placeholder="exp@tavaro.in" hint="Leave it empty to use exp@tavaro.in." />
              <Problem text={O.replyProblem(d.options)} />
            </div>
            <Switch label="Add a different message for each ticket" on={c.perTicket} set={(perTicket) => set({ perTicket })} />
            {c.perTicket && <div className={styles.stack}>{d.setup.tickets.map((t) => <Area key={t.id} label={t.name} value={c.byTicket[t.id] ?? ""} max={500} set={(v) => { set({ byTicket: { ...c.byTicket, [t.id]: v } }); setSee("email"); setTicket(t.id); }} placeholder="Only people with this ticket see it." />)}</div>}
          </section>
        </div>
        <aside className={styles.see} aria-label="Preview">
          <div className={b.tabs} style={{ marginTop: 0 }} role="group" aria-label="Preview">{(["page", "email"] as const).map((v) => <button key={v} type="button" className={b.tab} aria-pressed={see === v} onClick={() => setSee(v)}>{v === "page" ? "Page" : "Email"}</button>)}</div>
          <article>
            {see === "email" && <p className={styles.from}>From {d.pub.organizer.trim() || "Tavaro"}<br />Replies to {O.okEmail(c.replyTo) ? c.replyTo.trim() : "exp@tavaro.in"}</p>}
            <h2>{see === "page" ? "You're booked" : `Your tickets for ${d.title.trim() || "your event"}`}</h2>
            <p>{d.title.trim() || "Event title"}<br />{start ? T.showTime(start) : "Date not set"}<br />{where || "Place not set"}</p>
            {see === "page" ? c.page.trim() && <p className={styles.msg}>{c.page}</p> : <>{c.email.trim() && <p className={styles.msg}>{c.email}</p>}{extra && <p className={styles.msg}>{extra}</p>}</>}
            <p className={styles.stub}><span>{shown?.name ?? "Ticket"}</span><span>{d.setup.qr === "now" ? "QR code" : `QR code comes ${d.setup.qr} hours before`}</span></p>
          </article>
        </aside>
      </div>
    </div>
  );
}

/* ---------- Ticket changes ---------- */

export function Changes({ d, onChange }: Props) {
  const c = d.options.changes;
  const start = P.startOf(d);
  const set = (part: Partial<O.Options["changes"]>) => onChange({ ...d.options, changes: { ...c, ...part } });
  const on = c.type || c.date;
  const problem = O.changeProblem(d.options);
  return (
    <div className={b.main}>
      <Head title="Ticket changes" text="Let guests change a booking themselves, so they don't need to ask for a refund." />
      <section className={b.card}>
        <h2>What can guests change?</h2>
        <div className={styles.space}>
          <Check label="Ticket type" hint={d.setup.tickets.length < 2 ? "You have one ticket type, so there is nothing to change to yet." : "For example, from General Admission to a better ticket"} on={c.type} set={(type) => set({ type })} />
          <Check label="Date, time or event" hint="Move to another date, or to another of your events" on={c.date} set={(date) => set({ date })} />
        </div>
        {!on && <p className={b.note}>Nothing is ticked, so guests have to contact you to change a booking.</p>}
      </section>
      {on && (
        <>
          <section className={b.card}>
            <h2>The rules</h2>
            <div className={`${styles.space} ${styles.narrow}`}>
              <Field label="Stop changes, hours before the event" number value={c.hours} set={(hours) => set({ hours })} hint={!problem && start && repeats(d) && d.dates.length > 1 ? "Counted from the date each guest booked." : !problem && start ? `Guests can change until ${T.showTime(T.hoursBefore(start, Number(c.hours)))}.` : undefined} />
              <Problem text={problem} />
            </div>
            <Radios label="If the new ticket costs less" value={c.cheaper} set={(cheaper) => set({ cheaper })} options={[["refund", "Refund the difference"], ["keep", "Keep the difference", "Tell guests before they change"]]} />
            <p className={`${b.note} ${styles.space}`}>If the new ticket costs more, guests pay the difference.</p>
          </section>
          <section className={b.card}>
            <h2>Which tickets?</h2>
            <p className={`${b.note} ${b.hint}`}>Turn a ticket off to stop changes for people who hold it.</p>
            <div className={styles.space}>{d.setup.tickets.map((t) => <Switch key={t.id} label={t.name} on={!c.blocked.includes(t.id)} set={(yes) => set({ blocked: yes ? c.blocked.filter((x) => x !== t.id) : [...c.blocked, t.id] })} />)}</div>
          </section>
        </>
      )}
    </div>
  );
}

/* ---------- Waitlist ---------- */

export function Waitlist({ d, tab, onTab, onChange, onSetup }: Props & { tab: string; onTab: (tab: string) => void; onSetup: (s: T.Setup, o: O.Options) => void }) {
  const w = d.options.waitlist;
  const [now] = useState(T.indiaNow);
  const mode = O.waitMode(d.options, d.setup);
  const live = P.stateOf(d.pub, now) !== "draft" && mode !== "off";
  const people = tab === "people" && live;
  const set = (part: Partial<typeof w>) => onChange({ ...d.options, waitlist: { ...w, ...part } });
  // One list for the event and lists for single tickets never run together.
  const lists = (event: boolean, on: (t: T.Ticket) => boolean) => onSetup({ ...d.setup, tickets: d.setup.tickets.map((t) => ({ ...t, waitlist: on(t) })) }, { ...d.options, waitlist: { ...w, event } });
  const shown = d.setup.tickets.filter((t) => !t.hidden);
  const bad = O.waitProblems(d.options, d.setup);
  return (
    <div className={b.main}>
      <Head title="Waitlist" text="When tickets sell out, people can leave their name and take a spot if one opens up." />
      {live && <div className={tix.tabs} role="group" aria-label="Waitlist pages">{(["settings", "people"] as const).map((v) => <button key={v} type="button" aria-pressed={(v === "people") === people} onClick={() => onTab(v)}>{v === "people" ? "People waiting" : "Settings"}</button>)}</div>}
      {people ? <People d={d} set={set} /> : (
        <>
          <section className={b.card}>
            <h2>When does it open?</h2>
            <div className={styles.space}><Radios label="Waitlist" value={mode} set={(m) => lists(m === "event", (t) => m === "tickets" && !t.hidden)} options={[["off", "No waitlist"], ["event", "When the whole event is full", "One list for everyone"], ["tickets", "When a ticket sells out", "A list for each ticket you choose"]]} /></div>
            {mode === "tickets" && <div className={`${tix.nest} ${styles.space}`}>{shown.map((t) => <Check key={t.id} label={t.name} on={t.waitlist} set={(on) => lists(false, (x) => (x.id === t.id ? on : x.waitlist))} />)}</div>}
          </section>
          {mode !== "off" && (
            <>
              <section className={b.card}>
                <h2>When a spot opens up</h2>
                <div className={styles.space}><Radios label="Who offers it?" value={w.release} set={(release) => set({ release })} options={[["auto", "Offer it automatically", "The next person gets an email. If they don't take it in time, it goes to the person after them."], ["manual", "I'll choose who gets it", "You pick from the list yourself."]]} /></div>
                <div className={b.grid2}>
                  <Field label="Hours to respond" number value={w.hours} set={(hours) => set({ hours })} />
                  <Field label="Minutes" number value={w.minutes} set={(minutes) => set({ minutes })} />
                </div>
                <Problem text={bad.time} />
                <p className={`${b.note} ${styles.space}`}>Choose this before anyone joins, so everyone gets the same time.</p>
              </section>
              <section className={b.card}>
                <h2>Joining the list</h2>
                <div className={b.grid2}>
                  <div><Field label="Most people on the list" number value={w.max} set={(max) => set({ max })} placeholder="No limit" /><Problem text={bad.max} /></div>
                  <div><Field label="Tickets each person can ask for" number value={w.each} set={(each) => set({ each })} /><Problem text={bad.each} /></div>
                </div>
                <Switch label="Ask for a phone number as well as name and email" on={w.phone} set={(phone) => set({ phone })} />
              </section>
              <section className={b.card}>
                <h2>Emails</h2>
                <div className={`${styles.space} ${styles.stack}`}>
                  <Area label="When they join" value={w.joined} max={500} set={(joined) => set({ joined })} />
                  <Area label="When a spot opens up" value={w.released} max={500} set={(released) => set({ released })} />
                </div>
              </section>
            </>
          )}
        </>
      )}
    </div>
  );
}

function People({ d, set }: { d: Draft; set: (part: Partial<O.Options["waitlist"]>) => void }) {
  const w = d.options.waitlist;
  const [now, setNow] = useState(T.indiaNow);
  const list = d.pub.sample ? O.sampleWaiting(d) : [];
  const [said, setSaid] = useState("");
  if (!list.length) return <><p className={tix.said} role="status" data-on={said ? "" : undefined}>{said}</p><p className={styles.empty}>Nobody is waiting. People can join once tickets sell out.</p></>;
  const offer = (p: O.Waiting) => { const at = T.indiaNow(); setNow(at); set({ offers: { ...w.offers, [p.id]: at } }); setSaid(`Spot offered to ${p.name}. This is a trial, so no email was sent.`); };
  const remove = async (p: O.Waiting) => { if (await sure(`Take ${p.name} off the waitlist?`, "Take off waitlist", true)) { set({ gone: [...w.gone, p.id] }); setSaid(`${p.name} is off the waitlist.`); } };
  return (
    <>
      <p className={b.note}>{list.length} sample {list.length === 1 ? "person" : "people"}, not real ones, in the order they joined.{w.release === "auto" && " Spots are offered automatically. You can also offer one yourself."}</p>
      <p className={tix.said} role="status" data-on={said ? "" : undefined}>{said}</p>
      <div className={admin.panel} style={{ marginTop: 0 }}><table className={`${admin.table} ${admin.stack}`}>
        <thead><tr><th>Name</th><th>Contact</th><th>Wants</th><th>Status</th></tr></thead>
        <tbody>{list.map((p) => {
          const ends = w.offers[p.id] && O.offerEnds(w.offers[p.id], w);
          const open = !!ends && ends > now;
          return (
            <tr key={p.id}>
              <td>{p.name}</td>
              <td data-label="Contact"><span className={styles.contact}>{p.email}{w.phone && <><br />{p.phone}</>}</span></td>
              <td data-label="Wants">{p.count} {p.ticket}</td>
              <td data-label="Status"><span className={styles.status}>{open ? `Offered until ${T.showTime(ends)}` : ends ? "Offer ran out" : "Waiting"}
                {!open && <span className={tix.actions}><button type="button" className={tix.link} aria-label={`Offer a spot to ${p.name}`} onClick={() => offer(p)}>{ends ? "Offer again" : "Offer a spot"}</button><button type="button" className={tix.link} aria-label={`Remove ${p.name}`} onClick={() => remove(p)}>Remove</button></span>}</span></td>
            </tr>
          );
        })}</tbody>
      </table></div>
    </>
  );
}
