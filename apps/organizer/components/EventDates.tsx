"use client";

import { useState } from "react";
import { sure } from "@tavaro/ui/sure";
import * as D from "@/lib/dates";
import * as G from "@/lib/guests";
import { stateOf } from "@/lib/publish";
import * as T from "@/lib/tickets";
import type { Draft } from "@/lib/draft";
import { Select } from "./fields";
import boxes from "./fields.module.css";
import ui from "./ui.module.css";
import styles from "./dates.module.css";

/** Each choice is drawn as two weeks, with the days it is on filled in. */
const TYPES = [
  ["single", "One day", "It starts and ends on the same day or night.", [5]],
  ["days", "Several days in a row", "One ticket covers all the days, like a festival.", [3, 4, 5]],
  ["recurring", "Repeats on different dates", "Guests choose a date. Each date has its own places.", [2, 5, 9, 12]],
] as const;
const WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const LONG = { weekday: "long", day: "numeric", month: "long", year: "numeric" } as const;
const clock = (time: string) => T.showTime(`2027-01-01T${time}`).split(", ").at(-1);
const monthAfter = (month: string, n: number) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + n, 1)).toISOString().slice(0, 7);
const count = (n: number) => `${n} ${n === 1 ? "date" : "dates"}`;

type Props = { d: Draft; onChange: (part: Partial<Draft>) => void; children: React.ReactNode };

/** When the event is on. `children` is what still needs fixing. */
export function EventDates({ d, onChange, children }: Props) {
  // What was already typed carries over to the new choice.
  const choose = (type: Draft["type"]) => onChange({ type, ...(type === "recurring" ? !d.dates.length && d.startDate && { dates: [d.startDate] } : !d.startDate && d.dates.length > 0 && { startDate: D.startOf(d).slice(0, 10) }) });
  const time = (label: string, key: "startTime" | "endTime") => <label className={boxes.field}>{label}<input type="time" value={d[key]} onChange={(e) => onChange({ [key]: e.target.value })} /></label>;
  const day = (label: string, key: "startDate" | "endDate", min?: string) => <label className={boxes.field}>{label}<input type="date" value={d[key]} min={min} onChange={(e) => onChange({ [key]: e.target.value })} /></label>;
  const late = !!d.endTime && d.endTime <= d.startTime;
  const hours = `${d.startTime ? `, ${clock(d.startTime)}` : ""}${d.endTime ? ` to ${clock(d.endTime)}${late ? " the next day" : ""}` : ""}`;
  const long = d.endDate > d.startDate && !!d.startDate;
  return (
    <>
      <div className={styles.types} role="group" aria-label="How often it happens">
        {TYPES.map(([type, title, text, on]) => (
          <button key={type} type="button" aria-pressed={d.type === type} onClick={() => choose(type)}>
            <span className={styles.weeks} aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <i key={i} data-on={(on as readonly number[]).includes(i) ? "" : undefined} />)}</span>
            <strong>{title}</strong><span>{text}</span>
          </button>
        ))}
      </div>

      {d.type === "single" && <div className={styles.row} data-three="">{day("Date", "startDate")}{time("Start time", "startTime")}{time("End time", "endTime")}</div>}
      {d.type === "days" && <div className={styles.row}>{day("First day", "startDate")}{time("Starts at", "startTime")}{day("Last day", "endDate", d.startDate && D.addDays(d.startDate, 1))}{time("Ends at", "endTime")}</div>}
      {d.type === "recurring" && <>
        <div className={styles.row} data-times="">{time("Start time", "startTime")}{time("End time", "endTime")}</div>
        <p className={ui.note}>Every date starts and ends at these times.{late && " It ends the next morning."}</p>
        <Repeats d={d} onChange={onChange} />
      </>}

      {children}
      {d.type === "single" && (d.startDate ? <p className={styles.read}>{D.dayName(d.startDate, LONG)}{hours}</p> : <p className={ui.note}>If it runs past midnight, enter the time it ends, like 1:00 am.</p>)}
      {d.type === "days" && long && <p className={styles.read}><strong>{(Date.parse(d.endDate) - Date.parse(d.startDate)) / 86_400_000 + 1} days.</strong> {D.dayName(d.startDate, LONG)}{d.startTime && `, ${clock(d.startTime)}`}, to {D.dayName(d.endDate, LONG)}{d.endTime && `, ${clock(d.endTime)}`}</p>}
    </>
  );
}

function Repeats({ d, onChange }: Omit<Props, "children">) {
  const [now] = useState(T.indiaNow);
  const today = now.slice(0, 10);
  const coming = D.comingDates(d, now);
  const [month, setMonth] = useState((coming[0] ?? today).slice(0, 7));
  const [on, setOn] = useState<number[]>([5]);
  const [from, setFrom] = useState(coming[0] ?? today);
  const [until, setUntil] = useState("");
  const [said, setSaid] = useState("");
  const live = stateOf(d.pub, now) !== "draft";
  const rows = live ? G.bookings(d, now).filter(G.holds) : [];
  const booked = (day: string) => rows.filter((r) => r.on === day).reduce((n, r) => n + G.peopleOf(r), 0);
  /** Guests the team added by hand would be left without a date. */
  const kept = (day: string) => rows.some((r) => r.kind === "added" && r.on === day);
  const save = (dates: string[], text: string) => { onChange({ dates }); setSaid(text); };

  const remove = async (day: string) => {
    const name = D.dayName(day);
    if (kept(day)) return setSaid(`${name} has guests you added yourself. Cancel their bookings first, then remove it.`);
    const n = booked(day);
    if (n && !(await sure(`Remove ${name}?\n${n} ${n === 1 ? "person has" : "people have"} booked it. Those bookings move to your other dates.`, "Remove date", true))) return;
    save(d.dates.filter((x) => x !== day), `${name} is removed.`);
  };
  const flip = (day: string) => (d.dates.includes(day) ? remove(day) : d.dates.length >= D.MAX_DATES ? setSaid(`You can have up to ${D.MAX_DATES} dates.`) : save(D.withDates(d.dates, [day]), `${D.dayName(day)} is added.`));

  const start = from < today ? today : from;
  const found = D.everyWeek(start, until, on, D.MAX_DATES + 1).filter((x) => !d.dates.includes(x));
  const more = found.slice(0, D.MAX_DATES - d.dates.length);
  const why = !on.length ? "Choose at least one day of the week." : !until ? "Choose the last day to fill in up to." : until < start ? "The last day is before the first one." : !found.length ? "Those dates are already added." : !more.length ? `You can have up to ${D.MAX_DATES} dates.` : "";
  const fill = () => { save(D.withDates(d.dates, more), `${count(more.length)} added.${more.length < found.length ? ` You can have up to ${D.MAX_DATES}.` : ""}`); setMonth(more[0].slice(0, 7)); };
  const clear = async () => {
    const stay = d.dates.filter(kept);
    if (await sure(`Remove all ${count(d.dates.length)}?\n${stay.length ? "Dates with guests you added yourself will stay." : "You can add new ones afterwards."}`, "Remove all", true)) save(stay, "Dates removed.");
  };

  const first = `${month}-01`;
  const days = Number(D.addDays(`${monthAfter(month, 1)}-01`, -1).slice(8));
  const places = T.capacity(d.setup);
  return (
    <>
      <div className={styles.fill}>
        <h3>Fill in many dates</h3>
        <div className={styles.week} role="group" aria-label="Every">
          <span aria-hidden="true">Every</span>
          {WEEK.map((name, i) => <button key={name} type="button" aria-label={name} aria-pressed={on.includes(i)} onClick={() => setOn(on.includes(i) ? on.filter((x) => x !== i) : [...on, i])}>{name.slice(0, 3)}</button>)}
        </div>
        <div className={styles.span}>
          <label className={boxes.field}>From<input type="date" value={from} min={today} onChange={(e) => setFrom(e.target.value || today)} /></label>
          <label className={boxes.field}>Until<input type="date" value={until} min={start} onChange={(e) => setUntil(e.target.value)} /></label>
          <button type="button" className="btn outline sm" disabled={!!why} onClick={fill}>{why ? "Add dates" : `Add ${count(more.length)}`}</button>
        </div>
        {why && (until || !on.length) && <p className={ui.note}>{why}</p>}
      </div>

      <p className={ui.said} role="status" data-on={said ? "" : undefined}>{said}</p>

      <div className={styles.plan}>
        <section className={styles.month} aria-label="Calendar">
          <header>
            <button type="button" aria-label="Month before" disabled={month <= today.slice(0, 7)} onClick={() => setMonth(monthAfter(month, -1))}>←</button>
            <h3 aria-live="polite">{D.dayName(first, { month: "long", year: "numeric" })}</h3>
            <button type="button" aria-label="Month after" onClick={() => setMonth(monthAfter(month, 1))}>→</button>
          </header>
          <div className={styles.names} aria-hidden="true">{WEEK.map((x) => <span key={x}>{x.slice(0, 2)}</span>)}</div>
          <div className={styles.days}>{Array.from({ length: days }, (_, i) => {
            const day = `${month}-${String(i + 1).padStart(2, "0")}`;
            return <button key={day} type="button" style={i ? undefined : { gridColumnStart: D.weekday(first) + 1 }} aria-pressed={d.dates.includes(day)} aria-label={D.dayName(day, LONG)} data-today={day === today ? "" : undefined} disabled={day < today} onClick={() => flip(day)}>{i + 1}</button>;
          })}</div>
          <p className={ui.note}>Press a day to add it. Press it again to take it off.</p>
        </section>

        <section className={styles.list} aria-label="Your dates">
          <header><h3>{d.dates.length ? count(d.dates.length) : "No dates yet"}</h3>{d.dates.length > 1 && <button type="button" className={ui.link} onClick={clear}>Remove all</button>}</header>
          {d.dates.length ? <ul tabIndex={0} aria-label="Dates">{d.dates.map((day) => {
            const over = !coming.includes(day);
            return (
              <li key={day} data-over={over ? "" : undefined}>
                <span><strong>{D.dayName(day)}</strong>{over ? <small>Over</small> : live && places > 0 && <small>{booked(day)} of {places.toLocaleString("en-IN")} booked</small>}</span>
                {!over && <button type="button" className={ui.link} aria-label={`Remove ${D.dayName(day, LONG)}`} onClick={() => remove(day)}>Remove</button>}
              </li>
            );
          })}</ul> : <p className={ui.note}>Pick days in the calendar, or fill in many at once.</p>}
        </section>
      </div>
    </>
  );
}

/** Chooses one date of an event that repeats. Nothing to choose otherwise. `all` adds a first option for every date. */
export function DatePick({ d, value, set, all, label = "Date", error }: { d: Draft; value: string; set: (day: string) => void; all?: string; label?: string; error?: string | false }) {
  if (!D.repeats(d)) return null;
  return <Select label={label} value={value} set={set} error={error} options={[...(all ? [["", all]] : []), ...d.dates.map((x) => [x, D.dayName(x)])]} />;
}
/** The date a door list or check-in opens on: today's or the next one. */
export const doorDate = (d: Draft, now: string) => (D.repeats(d) ? D.startOf(d, now).slice(0, 10) : "");
