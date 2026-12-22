"use client";

import { useEffect, useRef, useState } from "react";
import { downloadCsv } from "@/lib/csv";
import * as O from "@/lib/options";
import { stateOf } from "@/lib/publish";
import { slug } from "@/lib/sales";
import * as T from "@/lib/tickets";
import type { Draft } from "./EventBuilder";
import { Box } from "./PublishStep";
import { Area, Check, Field, Icon, Radios, Select, Switch } from "./TicketsStep";
import b from "./builder.module.css";
import tix from "./tickets.module.css";
import styles from "./options.module.css";

type Form = O.Options["form"];
const WHEN = [["before", "Before payment"], ["after", "After payment"]] as const;

export function OrderForm({ d, tab, onTab, onChange }: { d: Draft; tab: string; onTab: (tab: string) => void; onChange: (o: O.Options) => void }) {
  const f = d.options.form;
  const qs = f.questions;
  const [now] = useState(T.indiaNow);
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<O.Question | null>(null);
  const [preview, setPreview] = useState(false);
  const [said, setSaid] = useState<{ text: string; undo?: O.Question[] } | null>(null);
  const live = stateOf(d.pub, now) !== "draft";
  const answers = tab === "answers" && live;
  const set = (part: Partial<Form>) => onChange({ ...d.options, form: { ...f, ...part } });
  const say = (questions: O.Question[], text: string, undo?: O.Question[]) => { set({ questions }); setSaid({ text, undo }); };

  const typed = q.trim();
  const found = O.find(q, qs);
  const add = (r: (typeof O.LIBRARY)[number]) => { say([...qs, O.newQuestion("", r)], `"${r.text}" added. Guests see it after payment, and it's optional.`); setQ(""); };
  const own = () => { setEdit(O.newQuestion(typed)); setQ(""); };
  const save = (x: O.Question) => {
    const next = { ...x, text: x.text.trim(), choices: O.hasChoices(x.kind) ? x.choices : [], to: x.all ? [] : x.to };
    const error = O.checkQuestion(next, qs);
    if (error) return error;
    say(qs.some((y) => y.id === x.id) ? qs.map((y) => (y.id === x.id ? next : y)) : [...qs, next], `"${next.text}" saved.`);
    setEdit(null);
    return "";
  };
  const minutes = O.minutesFor(qs);

  return (
    <div className={b.main}>
      <div className={b.topbar}>
        <h1 className="display-3">Order form</h1>
        <div><button type="button" className="btn outline sm" onClick={() => setPreview(true)}>Preview form</button></div>
      </div>
      {live && <div className={tix.tabs} role="group" aria-label="Order form pages">
        {(["questions", "answers"] as const).map((v) => <button key={v} type="button" aria-pressed={(v === "answers") === answers} onClick={() => onTab(v)}>{v === "answers" ? "Answers" : "Questions"}</button>)}
      </div>}

      {answers ? <Answers d={d} now={now} /> : (
        <>
          <section className={b.card}>
            <h2>Who answers?</h2>
            <div className={b.choices}>
              {([["buyer", "The person booking", "Quickest. One set of answers for each booking."], ["each", "Every guest", "One set for each ticket. Use it when you need everyone's name or choice."]] as const).map(([v, t, s]) => (
                <button key={v} type="button" className={b.choice} aria-pressed={f.who === v} onClick={() => set({ who: v })}><span>{t}</span><small>{s}</small></button>
              ))}
            </div>
          </section>

          <div className={styles.cols}>
            <section className={b.card}>
              <h2>Your questions</h2>
              <p className={`${b.note} ${b.hint}`}>Search for a ready-made question, or write your own.</p>
              <form className={styles.search} role="search" onSubmit={(e) => { e.preventDefault(); if (found.ready.length === 1) add(found.ready[0]); else if (typed && !found.always) own(); }}>
                <Field label="Find or write a question" value={q} max={120} set={setQ} placeholder="food, size, parking" />
              </form>
              <div className={styles.found} aria-live="polite">
                {!typed && found.ready.length > 0 && <p>Often asked</p>}
                {found.always && <p>You don&apos;t need to add this. Every booking already asks for a name, email, phone and billing address.</p>}
                <div className={b.pills}>
                  {found.ready.map((r) => <button key={r.text} type="button" className={b.pill} onClick={() => add(r)}><span aria-hidden="true">+</span><span>{r.text}</span></button>)}
                  {typed && <button type="button" className={`${b.pill} ${styles.own}`} onClick={own}><span aria-hidden="true">+</span><span>Write &ldquo;{typed}&rdquo; as your own question</span></button>}
                </div>
              </div>

              <p className={tix.said} role="status" data-on={said ? "" : undefined}>{said?.text}{said?.undo && <button type="button" onClick={() => say(said.undo!, "Put back.")}>Undo</button>}</p>

              {WHEN.map(([when, title]) => {
                const list = qs.filter((x) => x.when === when);
                return (
                  <div key={when} className={styles.when}>
                    <h3>{title}</h3>
                    <p>{when === "before" ? "Asked during checkout. A long form here can cost you bookings." : "Asked once the booking is safe. If a question is required, guests see their ticket after they answer it."}</p>
                    <ol>
                      {when === "before" && <li className={styles.fixed}><div><strong>{O.ALWAYS.join(", ")}</strong><small>Always asked. Needed for the ticket and the payment.</small></div></li>}
                      {list.map((x, i) => {
                        const names = d.setup.tickets.filter((t) => x.to.includes(t.id)).map((t) => t.name);
                        return (
                          <li key={x.id}>
                            <span className={tix.order}><button type="button" aria-label={`Move ${x.text} up`} disabled={i === 0} onClick={() => set({ questions: O.move(qs, x.id, -1) })}>↑</button><button type="button" aria-label={`Move ${x.text} down`} disabled={i === list.length - 1} onClick={() => set({ questions: O.move(qs, x.id, 1) })}>↓</button></span>
                            <div><strong>{x.text}</strong><small>{O.KINDS[x.kind]}{x.choices.length > 0 && `: ${x.choices.join(", ")}`}</small>{!x.all && <small>{names.length ? `Only for ${names.join(", ")}` : "Its tickets were removed, so nobody is asked. Edit it to choose others."}</small>}</div>
                            <span className={styles.need}>{x.required ? "Required" : "Optional"}</span>
                            <span className={tix.actions}>
                              <button type="button" className={tix.link} aria-label={`Edit ${x.text}`} onClick={() => setEdit(x)}>Edit</button>
                              <button type="button" className={tix.link} aria-label={`Remove ${x.text}`} onClick={() => say(qs.filter((y) => y.id !== x.id), `"${x.text}" removed.`, qs)}>Remove</button>
                            </span>
                          </li>
                        );
                      })}
                      {when === "after" && !list.length && <li className={styles.none}>Nothing yet. Questions you add appear here.</li>}
                    </ol>
                  </div>
                );
              })}
            </section>

            <aside className={styles.side}>
              <dl><div><dt>Time to fill in</dt><dd>{minutes} min</dd></div><div><dt>Your questions</dt><dd>{qs.length}</dd></div></dl>
              {f.who === "each" && <p>That is for each guest, so a group of four takes about {minutes * 4} minutes.</p>}
              <p>{qs.filter((x) => x.required).length > 3 ? "More than three questions are required. Make some optional so people finish booking." : "Short forms get more bookings. Only ask for what you will use."}</p>
            </aside>
          </div>

          <section className={b.card}>
            <h2>Form settings</h2>
            <Switch label="Guests can change their answers after booking" on={f.canEdit} set={(canEdit) => set({ canEdit })} />
            <div className={styles.narrow}>
              <Select label="Time to finish booking" value={f.minutes} set={(v) => set({ minutes: v })} options={["10", "15", "20", "30"].map((m) => [m, `${m} minutes`])} />
              <p className={b.note}>Their tickets are held for this long. After that, they go back on sale.</p>
              {(f.who === "each" ? minutes * 4 : minutes) > Number(f.minutes) && <p className={styles.warn}>{f.who === "each" ? "A group of four may" : "Guests may"} not finish in {f.minutes} minutes. Allow more time or ask less.</p>}
            </div>
            <div className={styles.space}><Area label="Note at the top of the form" value={f.note} max={300} set={(note) => set({ note })} placeholder="Please give each guest's name as it appears on their ID." /></div>
          </section>
        </>
      )}

      {edit && <Edit start={edit} tickets={d.setup.tickets} onSave={save} onClose={() => setEdit(null)} />}
      {preview && <Preview d={d} onClose={() => setPreview(false)} />}
    </div>
  );
}

function Edit({ start, tickets, onSave, onClose }: { start: O.Question; tickets: T.Ticket[]; onSave: (q: O.Question) => string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [x, setX] = useState(start);
  const [choices, setChoices] = useState(start.choices.join("\n"));
  const [error, setError] = useState("");
  useEffect(() => { ref.current?.showModal(); }, []);
  const set = (part: Partial<O.Question>) => { setX({ ...x, ...part }); setError(""); };
  return (
    <dialog ref={ref} className={tix.side} onClose={onClose} aria-labelledby="question-title">
      <form noValidate onSubmit={(e) => { e.preventDefault(); setError(onSave({ ...x, choices: O.toChoices(choices) })); }}>
        <header><h2 id="question-title">Question</h2><button type="button" className={tix.close} aria-label="Close" onClick={() => ref.current?.close()}><Icon of="close" /></button></header>
        <div className={tix.fields}>
          <Field label="What do you want to ask?" value={x.text} max={120} set={(text) => set({ text })} />
          <Select label="Kind of answer" value={x.kind} set={(kind) => set({ kind: kind as O.QKind })} options={Object.entries(O.KINDS)} />
          {O.hasChoices(x.kind) && <Area label="Choices, one on each line" value={choices} max={600} set={(v) => { setChoices(v); setError(""); }} placeholder={"Vegetarian\nNon-vegetarian"} />}
          <Radios label="When to ask" value={x.when} set={(when) => set({ when })} options={[["after", "After payment", "Keeps checkout short"], ["before", "Before payment", "For answers you need before they pay"]]} />
          <Switch label="They must answer" on={x.required} set={(required) => set({ required })} />
          <Radios label="Who is asked?" value={x.all ? "all" : "some"} set={(v) => set({ all: v === "all" })} options={[["all", "Every ticket"], ["some", "Only some tickets"]]} />
          {!x.all && <div className={tix.nest}>{tickets.map((t) => <Check key={t.id} label={t.name} on={x.to.includes(t.id)} set={(on) => set({ to: on ? [...x.to, t.id] : x.to.filter((y) => y !== t.id) })} />)}</div>}
        </div>
        <footer><p role="alert">{error}</p><button type="button" className="btn outline sm" onClick={() => ref.current?.close()}>Cancel</button><button type="submit" className="btn solid sm">Save</button></footer>
      </form>
    </dialog>
  );
}

function Preview({ d, onClose }: { d: Draft; onClose: () => void }) {
  const f = d.options.form;
  const tickets = d.setup.tickets.filter((t) => !t.hidden);
  const [ticket, setTicket] = useState(tickets[0]?.id ?? "");
  const asked = (when: string) => f.questions.filter((x) => x.when === when && (x.all || x.to.includes(ticket)));
  return (
    <Box title="Order form" onClose={onClose}>
      <p>What guests see. Nothing you type here is saved.</p>
      <div className={styles.preview}>
        {tickets.length > 1 && <Select label="Booking which ticket?" value={ticket} set={setTicket} options={tickets.map((t) => [t.id, t.name])} />}
        {f.note.trim() && <p className={styles.note}>{f.note}</p>}
        <h3>{f.who === "each" ? "Guest 1 of 2" : "Your details"}</h3>
        {["Name", "Email", "Phone", "Billing address"].map((x) => <label key={x} className={b.field}>{x}<input autoComplete="off" /></label>)}
        {asked("before").map((x) => <Ask key={x.id} q={x} />)}
        <span className="btn solid sm" aria-disabled="true">Pay and book</span>
        {asked("after").length > 0 && <><h3>After payment</h3>{asked("after").map((x) => <Ask key={x.id} q={x} />)}</>}
      </div>
    </Box>
  );
}

function Ask({ q }: { q: O.Question }) {
  const label = <span className={styles.ask}>{q.text}{!q.required && <i> (optional)</i>}</span>;
  if (q.kind === "agree") return <label className={tix.check}><input type="checkbox" />{label}</label>;
  if (q.kind === "one" && q.choices.length > 4) return <label className={b.field}>{label}<select><option>Choose</option>{q.choices.map((c) => <option key={c}>{c}</option>)}</select></label>;
  if (q.kind === "one" || q.kind === "many" || q.kind === "yesno") {
    return <fieldset className={tix.radios}><legend>{label}</legend>{(q.kind === "yesno" ? ["Yes", "No"] : q.choices).map((c) => <label key={c} className={tix.check}><input type={q.kind === "many" ? "checkbox" : "radio"} name={q.id} />{c}</label>)}</fieldset>;
  }
  return <label className={b.field}>{label}{q.kind === "long" ? <textarea rows={3} /> : <input type={q.kind === "short" ? "text" : q.kind} autoComplete="off" />}</label>;
}

function Answers({ d, now }: { d: Draft; now: string }) {
  const qs = d.options.form.questions;
  const rows = d.pub.sample ? O.sampleAnswers(d, now) : [];
  if (!qs.length) return <p className={styles.empty}>Add a question first. The answers are counted here.</p>;
  if (!rows.length) return <p className={styles.empty}>No answers yet. They show here as people book.</p>;
  const save = () => downloadCsv(`${slug(d.title) || "event"}-answers.csv`, [["Booking", "Name", "Email", "Ticket", ...qs.map((x) => x.text)], ...rows.map((r) => [r.code, r.name, r.email, r.ticket, ...r.values.map((v) => v ?? "Not asked")])]);
  return (
    <>
      <div className={b.topbar}><p className={b.note}>Sample answers from {rows.length} {d.options.form.who === "each" ? "guests" : "bookings"}, not real ones.</p><button type="button" className="btn outline sm" onClick={save}>Download answers</button></div>
      <div className={styles.answers}>
        {qs.map((x, i) => {
          const values = rows.map((r) => r.values[i]).filter((v) => v !== null);
          const given = values.filter(Boolean).length;
          return (
            <section key={x.id} className={b.card}>
              <h2>{x.text}</h2>
              <p className={`${b.note} ${b.hint}`}>{given} of {values.length} answered</p>
              {(O.hasChoices(x.kind) || x.kind === "yesno") && <ul>{O.tally(x, values).map(([name, n]) => <li key={name}><span>{name}</span><b>{n}</b><i style={{ width: `${given ? (n / given) * 100 : 0}%` }} /></li>)}</ul>}
              {(x.kind === "short" || x.kind === "long" || x.kind === "number" || x.kind === "date") && <p className={b.note}>Download the answers to read each one.</p>}
            </section>
          );
        })}
      </div>
    </>
  );
}
