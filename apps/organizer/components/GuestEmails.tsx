"use client";

import { useState } from "react";
import ui from "./ui.module.css";
import admin from "@tavaro/ui/admin.module.css";
import { sure } from "@tavaro/ui/sure";
import * as G from "@/lib/guests";
import * as T from "@/lib/tickets";
import type { Draft } from "@/lib/draft";
import { usePages } from "./Pages";
import { changed, SidePanel } from "./Popup";
import { Head, Said, type Page } from "./screen";
import { Area, Check, Field, Moment, Problem, Radios, Select } from "./fields";
import opt from "./options.module.css";
import styles from "./guests.module.css";

const WHO: [G.Mail["who"], string][] = [["all", "Everyone coming"], ["tickets", "People with certain tickets"], ["unpaid", "People who haven't paid yet"], ["lists", "People on guest lists"]];
const WHEN: [G.Mail["when"], string][] = [["now", "Now"], ["before", "Days before the event"], ["after", "Days after the event"], ["at", "On a date and time"]];
const whoText = (m: G.Mail) => WHO.find(([v]) => v === m.who)![1];
const rule = (m: G.Mail) => (m.when === "before" || m.when === "after" ? (Number(m.days) ? `${m.days} ${m.days === "1" ? "day" : "days"} ${m.when} the event` : m.when === "before" ? "When it starts" : "When it ends") : "");

export function GuestEmails({ d, onChange }: Page) {
  const [now, setNow] = useState(T.indiaNow);
  const [tab, setTab] = useState<"waiting" | "sent">("waiting");
  const [edit, setEdit] = useState<G.Mail | null>(null);
  const [said, setSaid] = useState("");
  const mails = d.guests.mails;
  const waiting = mails.filter((m) => G.mailState(m, d, now) !== "sent").sort((x, y) => G.sendAt(x, d).localeCompare(G.sendAt(y, d)));
  const sent = mails.filter((m) => G.mailState(m, d, now) === "sent").sort((x, y) => G.sendAt(y, d).localeCompare(G.sendAt(x, d)));
  const list = tab === "waiting" ? waiting : sent;
  const { cut, first } = usePages();
  const { from, to, pager } = cut(list.length);
  const put = (next: G.Mail[], text: string) => { onChange({ guests: { ...d.guests, mails: next } }); setSaid(text); };
  const save = (m: G.Mail) => {
    const at = T.indiaNow();
    const x: G.Mail = { ...m, made: at, ...(m.when === "now" && { sentAt: at, count: G.recipients(m, d, at).to.length }) };
    setNow(at);
    put(mails.some((y) => y.id === m.id) ? mails.map((y) => (y.id === m.id ? x : y)) : [...mails, x], x.sentAt ? "Marked as sent. This is a trial, so no email went out." : "Email scheduled. Nothing goes out until emails are connected.");
    setTab(x.sentAt ? "sent" : "waiting");
    setEdit(null);
  };
  const subject = (m: G.Mail) => G.fill(m.subject, d, "");
  return (
    <div className={ui.main}>
      <Head title="Emails to guests" text="Reminders and changes, sent to people who are coming."><button type="button" className="btn solid sm" onClick={() => setEdit(G.newMail())}>New email</button></Head>
      <p className={ui.callout}>Only write about this event here: times, parking, what to bring. Offers and future events are marketing, and guests have to agree to those first.</p>
      <Said text={said} />
      <div className={ui.tabs} role="group" aria-label="Emails" data-rows="">{([["waiting", `Scheduled ${waiting.length}`], ["sent", `Sent ${sent.length}`]] as const).map(([v, t]) => <button key={v} type="button" aria-pressed={tab === v} onClick={() => { setTab(v); first(); }}>{t}</button>)}</div>
      {list.length ? (
        <div className={`${admin.panel} ${ui.flat}`}><table className={`${admin.table} ${admin.stack}`}>
          <thead><tr><th>Subject</th><th>To</th><th>When</th><th>Status</th></tr></thead>
          <tbody>{list.slice(from, to).map((m) => {
            const state = G.mailState(m, d, now);
            const count = m.sentAt ? m.count : G.recipients(m, d, now).to.length;
            return (
              <tr key={m.id}>
                <td>{subject(m)}</td>
                <td data-label="To"><span>{whoText(m)}<small>{count} {count === 1 ? "person" : "people"}{!m.sentAt && state === "scheduled" && " so far"}</small></span></td>
                <td data-label="When"><span>{G.mailWhen(m, d)}{rule(m) && <small>{rule(m)}</small>}</span></td>
                <td data-label="Status"><span className={ui.status}><span>{state === "sent" ? "Sent" : state === "scheduled" ? "Scheduled" : "Time has passed"}{state === "sent" && <small>Trial only</small>}</span>
                  <span className={ui.actions}>
                    {state !== "sent" && <button type="button" className={ui.link} aria-label={`Edit ${subject(m)}`} onClick={() => setEdit(m)}>Edit</button>}
                    <button type="button" className={ui.link} aria-label={`Copy ${subject(m)}`} onClick={() => setEdit({ ...m, id: G.newId(), sentAt: "", count: 0, made: "" })}>Copy</button>
                    {state !== "sent" && <button type="button" className={ui.link} aria-label={`Delete ${subject(m)}`} onClick={async () => { if (await sure(`Delete "${subject(m)}"?\nIt won't be sent.`, "Delete email", true)) put(mails.filter((x) => x.id !== m.id), "Email deleted."); }}>Delete</button>}
                  </span></span></td>
              </tr>
            );
          })}</tbody>
        </table></div>
      ) : <p className={ui.empty}>{tab === "waiting" ? "Nothing is scheduled. A reminder two days before helps people turn up." : "Nothing has been sent yet."}</p>}
      {pager}
      {edit && <EmailPanel first={edit} d={d} onSave={save} onClose={() => setEdit(null)} />}
    </div>
  );
}

function EmailPanel({ first, d, onSave, onClose }: { first: G.Mail; d: Draft; onSave: (m: G.Mail) => void; onClose: () => void }) {
  const [m, setM] = useState(first);
  const [now] = useState(T.indiaNow);
  const [tried, setTried] = useState(false);
  const [see, setSee] = useState(false);
  const set = (part: Partial<G.Mail>) => setM({ ...m, ...part });
  const bad = G.checkMail(m, d, now);
  const count = Object.keys(bad).length;
  const { to, without } = G.recipients(m, d, now);
  const at = m.when === "now" || bad.when ? "" : G.sendAt(m, d);
  const submit = async () => {
    setTried(true);
    if (count) return setSee(false);
    if (m.when !== "now" || (await sure(`Send to ${to.length} ${to.length === 1 ? "person" : "people"} now?\nIn this trial no email goes out.`, "Send now"))) onSave(m);
  };
  return (
    <SidePanel title={see ? "Preview" : "Email"} typed={changed(first, m)} onClose={onClose} onSubmit={submit} save={m.when === "now" ? "Send now" : "Schedule"}
      error={!tried || !count ? "" : count === 1 ? "Fix one thing above to save." : `Fix ${count} things above to save.`}
      other={<button type="button" className="btn outline sm" onClick={() => setSee(!see)}>{see ? "Back to writing" : "Preview"}</button>}>
        {see ? (
          <article className={styles.mail}><p className={opt.from}>To {to[0]?.name ?? "your guest"}</p><h3>{G.fill(m.subject, d, to[0]?.name ?? "") || "No subject"}</h3><p>{G.fill(m.body, d, to[0]?.name ?? "") || "No message"}</p></article>
        ) : (
          <>
            <div><Select label="Who gets it" value={m.who} set={(v) => set({ who: v as G.Mail["who"] })} options={WHO} />
              {m.who === "tickets" && <div className={ui.space}>{d.setup.tickets.map((t) => <Check key={t.id} label={t.name} on={m.to.includes(t.id)} set={(on) => set({ to: on ? [...m.to, t.id] : m.to.filter((x) => x !== t.id) })} />)}</div>}
              <p className={`${ui.note} ${styles.gap}`}>{to.length} {to.length === 1 ? "person" : "people"} right now{without > 0 && `. ${without} without an email ${without === 1 ? "is" : "are"} left out`}.</p>
              <Problem text={tried && bad.to} /></div>
            <div><Field label="Subject" value={m.subject} max={100} set={(subject) => set({ subject })} error={tried && bad.subject} /></div>
            <div><Area label="Message" value={m.body} max={2000} set={(body) => set({ body })} error={tried && bad.body} />
              <p className={styles.words}>Add their {G.WORDS.map((w) => <button key={w} type="button" className={ui.pill} aria-label={`Add the ${w}`} onClick={() => set({ body: `${m.body}{${w}}`.slice(0, 2000) })}>{w}</button>)}</p></div>
            <div><Radios label="When to send" value={m.when} set={(when) => set({ when })} options={WHEN} />
              {(m.when === "before" || m.when === "after") && <Field label="How many days" number value={m.days} set={(days) => set({ days })} />}
              {m.when === "at" && <Moment label="Date and time" value={m.at} set={(v) => set({ at: v })} hint="India time." />}
              {at && <p className={`${ui.note} ${styles.gap}`}>Goes out {T.showTime(at)}.{m.when !== "at" && " It moves if you change the event date."}</p>}
              <Problem text={(tried || m.when !== "at") && bad.when} /></div>
          </>
        )}
    </SidePanel>
  );
}
