"use client";

import Link from "next/link";
import { sure } from "@tavaro/ui/sure";
import { useRef, useState } from "react";
import { publishBuiltAction, takeOffSaleAction } from "@/app/actions";
import { forSale, markOf, siteStops, toSite } from "@/lib/connect";
import * as P from "@/lib/publish";
import { repeats, whenText } from "@/lib/dates";
import * as T from "@/lib/tickets";
import type { Draft } from "@/lib/draft";
import { ACCESS, ConfirmPublish, Published } from "./PublishPopups";
import { RefundRules } from "./RefundRules";
import { PartTop } from "./PartTop";
import { Field, Icon, Moment, Problem, Radios, Select, Switch } from "./fields";
import ui from "./ui.module.css";
import page from "./page.module.css";
import styles from "./publish.module.css";

const TYPES = ["Appearance or signing", "Camp, trip or retreat", "Class, training or workshop", "Concert or performance", "Conference", "Dinner or gala", "Festival or fair", "Game or competition", "Meeting or networking", "Party or social gathering", "Screening", "Seminar or talk", "Tour", "Tournament", "Other"];
// The same groups as the Experiences page on the Tavaro site.
const CATEGORIES = ["Social & Cultural", "Corporate", "Wellness", "The Golden Society"];
/** With the one it has now, when that was typed on the event's own page. */
const options = (list: string[], now: string) => [["", "Choose"], ...[...new Set([...list, now])].filter(Boolean).map((x) => [x, x])];

/** Step 3 is three short pages of choices and a last look. Which one is open is in the address, as `tab`. */
const PARTS = [
  { id: "find", label: "Category and tags", at: ["find"] },
  { id: "access", label: "Visibility", at: ["access", "time"] },
  { id: "refunds", label: "Refunds", at: ["refunds"] },
  { id: "", label: "Review", at: [] as string[] },
];
/** The page that holds a box, by the box's id. */
export const publishPartOf = (at = "") => PARTS.find((x) => x.at.includes(at))?.id ?? "";
export const publishPartsOf = (stops: P.Blocker[]) => PARTS.map(({ id, label, at }) => ({ id, label, done: at.length > 0 && !stops.some((x) => x.step === "publish" && at.includes(x.at!)) }));

export function PublishStep({ d, tab, onPart, onChange, onSave, onFix, onPreview, onNew }: { d: Draft; tab: string; onPart: (part: string) => void; onChange: (p: P.Publishing) => void; onSave: () => Promise<unknown>; onFix: (step: P.Step, at?: string) => void; onPreview: () => void; onNew: () => void }) {
  const p = d.pub;
  const [now, setNow] = useState(T.indiaNow);
  const [asked, setAsked] = useState(false);
  const [box, setBox] = useState<"" | "confirm" | "done">("");
  const [said, setSaid] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const list = useRef<HTMLElement>(null);
  const [checked, setChecked] = useState<string[]>([]); // the parts someone tried to leave
  const set = (part: Partial<P.Publishing>) => { onChange({ ...p, ...part }); setSaid(""); };
  const stops = siteStops(d, now);
  const state = P.stateOf(p, now);
  const draft = state === "draft";
  const money = P.takesMoney(d);
  const each = repeats(d) && d.dates.length > 1;
  const by = each ? "" : P.refundBy(d);
  const sent = !draft && !!p.site;
  const changed = !stops.length && (!sent || p.sent !== markOf(d));
  const price = P.fromPrice(d, now);
  const people = `${T.capacity(d.setup).toLocaleString("en-IN")} people${each ? " on each date" : ""}`;

  /** Checks again at this moment, so a page left open can't publish with a time that has passed. */
  const check = () => { const at = T.indiaNow(); setNow(at); return siteStops(d, at).length ? "" : at; };
  const ask = () => { setAsked(true); if (check()) setBox("confirm"); else requestAnimationFrame(() => { list.current?.focus({ preventScroll: true }); list.current?.scrollIntoView({ block: "center" }); }); };
  /** Runs one change in the booking system. Only when it worked does the draft follow. */
  const send = async (work: () => Promise<{ error?: string } | null>) => {
    setBusy(true); setError("");
    const failed = await work().then((r) => r?.error, () => "Couldn't reach the booking system. Check your connection and try again.");
    setBusy(false); setError(failed ?? "");
    return !failed;
  };
  const publish = async () => {
    const at = check();
    if (!at) return setBox("");
    const update = sent;
    if (!(await send(async () => {
      await onSave().catch(() => undefined); // the first save changes the address, which would undo a press on "Open event"
      const x = toSite(d), mark = markOf(d);
      let r = await publishBuiltAction(x, d.cover);
      if (r?.clash && (await sure(`Someone else changed "${d.title}"\nThat was after you started these changes. Publishing puts yours in place of theirs. To see theirs first, open the event's page in another tab.`, "Publish mine anyway", true))) r = await publishBuiltAction({ ...x, version: undefined }, d.cover);
      // The same tickets as in x, in the same order. Real sales replace the sample ones.
      if (r?.saved) onChange({ ...p, liveAt: p.when === "later" ? p.at : (sent && p.liveAt) || at, site: r.saved.id, version: r.saved.version, siteTickets: Object.fromEntries(forSale(d).map((t, i) => [t.id, r.saved!.tickets[i]])), sent: mark, sample: false });
      return r;
    }))) return;
    if (update) { setBox(""); setSaid("Updated. Guests see the changes now."); } else setBox("done");
  };
  const offSale = async () => {
    if (state === "published" && !(await sure(`Take "${d.title}" off sale?\nNo one can book it until you publish it again. Nothing you wrote is lost.`, "Take off sale"))) return;
    if (p.site && !(await send(() => takeOffSaleAction(p.site)))) return;
    set({ liveAt: "" });
    setSaid("Back to a draft. Nothing you wrote was lost.");
  };

  const tips: [text: string, step: P.Step, at?: string][] = [];
  if (!d.overview.trim()) tips.push(["Tell people what to expect", "page", "about"]);
  if (!d.faqs.length) tips.push(["Answer common questions before people ask", "page", "faqs"]);
  if (!d.setup.promos.length) tips.push(["A promo code to share", "tickets", "promotions"]);
  if (!d.setup.addons.length) tips.push(["Parking or food to go with the ticket", "tickets", "add-ons"]);

  const i = Math.max(0, PARTS.findIndex((x) => x.id === (PARTS.some((y) => y.id === tab) ? tab : "")));
  const part = PARTS[i], before = PARTS[i - 1];
  const review = !part.id;
  const after = draft ? PARTS[i + 1] : PARTS.at(-1)!; // an event that is out needs no tour, only its last look
  const here = stops.filter((x) => x.step === "publish" && part.at.includes(x.at!));
  const tried = checked.includes(part.id);
  const wrong = (at: string) => tried && here.find((x) => x.at === at)?.text;
  const next = () => {
    if (!here.length) return onPart(after.id);
    setChecked([...checked, part.id]);
    requestAnimationFrame(() => document.querySelector<HTMLElement>('main [aria-invalid="true"]')?.focus());
  };
  const [title, text] = part.id === "find" ? ["Category and tags", "The right words bring the right people."]
    : part.id === "access" ? [draft ? "Who can see it, and when" : "Who can see it", "You can change who can see it at any time."]
    : part.id === "refunds" ? ["Refunds", money ? "After the first paid booking, you can make these terms easier for guests, but not stricter." : "What guests can expect if plans change."]
    : [state === "scheduled" ? "Publishing is scheduled" : sent ? "Published" : "Review and publish", sent ? "What guests see now, and what you can still change." : "One last look before people can book."];

  return (
    <div className={`${ui.main} ${page.page}`}>
      <PartTop title={title} text={text} parts={PARTS} now={part.id} onPart={onPart} onPreview={onPreview} />

      <p className={ui.said} role="status" data-on={said ? "" : undefined}>{said}</p>

      {part.id === "find" && <section id="find" className={page.card}>
        <div className={styles.pair}>
          <div><Select label="Type" value={p.kind} set={(kind) => set({ kind })} options={options(TYPES, p.kind)} error={tried && !p.kind && "Choose the type of event."} /></div>
          <div><Select label="Category" value={p.category} set={(category) => set({ category })} options={options(CATEGORIES, p.category)} error={tried && !p.category && "Choose a category."} /></div>
        </div>
        <Tags tags={p.tags} set={(tags) => set({ tags })} />
        {p.access === "public" && <Switch label="Show it first on the booking pages" on={p.pin} set={(pin) => set({ pin })} />}
      </section>}

      {part.id === "access" && <div className={draft ? page.two : ui.stack}>
        <section id="access" className={page.card}>
          <Radios label="Who can see it" value={p.access} set={(access) => set({ access })} options={[["public", "Everyone", "On the Tavaro site and in search engines"], ["link", "People with the link", "Only the people you send it to"], ["password", "People with the password", "They need the link and a password"]]} />
          {p.access === "password" && <div><Field label="Event password" value={p.password} max={30} set={(password) => set({ password })} error={wrong("access")} hint={p.kept?.password ? "Leave it empty to keep the password it has now." : "Share it with guests. Don't reuse a password of your own."} /></div>}
        </section>
        {draft && <section id="time" className={page.card}>
          <Radios label="When it goes live" value={p.when} set={(when) => set({ when })} options={[["now", "Now", "As soon as you press publish"], ["later", "Later", "At a date and time you choose"]]} />
          {p.when === "later" && <div><Moment label="Publish on" value={p.at} set={(at) => set({ at })} hint="India time. Ticket sales can't start before this." {...(wrong("time") && { "aria-invalid": true, "aria-describedby": "time-wrong" })} /><Problem id="time-wrong" text={wrong("time")} /></div>}
        </section>}
      </div>}

      {part.id === "refunds" && <section id="refunds" className={page.card}>
        {money ? <><div className={styles.rules}><RefundRules p={p} set={set} by={by} /></div><Problem text={wrong("refunds")} /></> : <p className={ui.note}>Nothing on this event costs money, so no refund policy is needed.</p>}
      </section>}

      {review && <div className={styles.review} data-two={stops.length > 0 || (tips.length > 0 && draft) ? "" : undefined}>
        <section className={styles.bill} aria-label="Your event at a glance">
          <div className={styles.photo} style={d.cover ? { backgroundImage: `url(${d.cover})` } : undefined}>{!d.cover && <button type="button" className={ui.link} onClick={() => onFix("page", "cover")}>Add a cover photo</button>}</div>
          <div className={styles.about}>
            <h2>{d.title.trim() || "Untitled event"}</h2>
            <p>{whenText(d, now)}<br />{d.where === "venue" ? d.place || "Place not set" : d.where === "online" ? "Online" : "Place to be announced"}</p>
            <p className={styles.price}>{price}, {people}</p>
            {!draft && (
              <span className={ui.actions}>
                {(sent || state === "scheduled") && <button type="button" className={ui.link} onClick={offSale} disabled={busy}>{state === "scheduled" ? "Cancel publishing" : "Take off sale"}</button>}
                <button type="button" className={ui.link} onClick={onNew}>Start a new event</button>
              </span>
            )}
          </div>
          <dl className={styles.terms}>
            <div><dt>{sent && state !== "scheduled" ? "Went live" : "Goes live"}</dt><dd>{!sent && state !== "scheduled" ? (p.when === "now" ? "As soon as you publish" : p.at ? T.showTime(p.at) : "Time not set") : T.showTime(p.liveAt)}</dd></div>
            <div><dt>Who can see it</dt><dd>{ACCESS[p.access]}</dd></div>
            <div><dt>Refunds</dt><dd>{!money ? "Nothing to refund" : p.refunds === "no" ? "Not allowed" : by ? `Until ${T.showTime(by)}` : "Allowed"}</dd></div>
          </dl>
        </section>
        <div className={page.stack}>
          {stops.length > 0 && (
            <section ref={list} tabIndex={-1} className={styles.stops} data-asked={asked || sent ? "" : undefined} aria-label="To do before publishing">
              <h2>{stops.length === 1 ? "One thing" : `${stops.length} things`} to do before you publish</h2>
              <ul>{stops.map((s) => <li key={s.text}><span>{s.text}</span><button type="button" className={ui.link} aria-label={`Fix: ${s.text}`} onClick={() => { if (s.step === "publish") setChecked([...checked, publishPartOf(s.at)]); onFix(s.step, s.at); }}>Fix</button></li>)}</ul>
            </section>
          )}
          {tips.length > 0 && draft && (
            <section className={styles.tips}>
              <h2>Worth adding</h2>
              <p className={ui.note}>None of these stop you from publishing.</p>
              <ul>{tips.map(([text, step, at]) => <li key={text}><span>{text}</span><button type="button" className={ui.link} aria-label={`Add: ${text}`} onClick={() => onFix(step, at)}>Add</button></li>)}</ul>
            </section>
          )}
        </div>
      </div>}
      {review && !draft && !p.site && <p className={ui.note}>This was a trial run. Guests can&apos;t see the event until you publish it to the booking pages.</p>}
      {error && box !== "confirm" && <p className={styles.wrong} role="alert">{error}</p>}

      <div className={ui.foot}>
        {!review ? <p>{here.length ? <><strong>{here.length} {here.length === 1 ? "thing" : "things"} left here</strong>{here.map((x) => x.text).join(" ")}</> : <><strong>This part is ready</strong>{draft ? `Next: ${after.label.toLowerCase()}.` : "Go to Review to send your changes."}</>}</p>
        : sent && !stops.length ? <p><strong>{changed ? "Changes not sent" : state === "scheduled" ? `Goes live ${T.showTime(p.liveAt)}` : "Your event is live"}</strong>{changed ? "Guests still get the event as it was." : state === "scheduled" ? "Nobody can see it before then." : "Guests see exactly what is here."}</p>
        : stops.length ? <p><strong>{stops.length} {stops.length === 1 ? "thing" : "things"} left to do</strong>They are listed above.</p>
        : <p><strong>Ready to publish</strong>{p.when === "later" ? `It goes live ${T.showTime(p.at)}.` : "It goes live as soon as you confirm."}</p>}
        <div className={page.ways}>
          {before && <button type="button" className="btn outline sm" onClick={() => onPart(before.id)}>Back</button>}
          {!review ? <button type="button" className="btn solid sm" onClick={next}>{draft ? "Continue" : "Review"}</button>
          : sent && !stops.length && !changed ? <Link className="btn solid sm" href={`/events/${p.site}`}>Open event</Link>
          : <button type="button" className="btn solid sm" onClick={ask}>{sent ? "Send changes" : p.when === "later" ? "Schedule event" : "Publish now"}</button>}
        </div>
      </div>

      {box === "confirm" && <ConfirmPublish d={d} now={now} seats={`${price}, ${people}`} by={by} sent={sent} busy={busy} error={error} onPublish={publish} onClose={() => setBox("")} />}
      {box === "done" && <Published d={d} scheduled={state === "scheduled"} onClose={() => setBox("")} />}
    </div>
  );
}

function Tags({ tags, set }: { tags: string[]; set: (t: string[]) => void }) {
  const [typed, setTyped] = useState("");
  const add = () => { set(P.addTags(tags, typed)); setTyped(""); };
  const full = tags.length >= P.MAX_TAGS;
  return (
    <div className={styles.words}>
      <h3>Tags</h3>
      <p className={ui.note}>Words people might search for: the music, the mood, the area.</p>
      {tags.length > 0 && <ul className={styles.tags}>{tags.map((t) => <li key={t}>{t}<button type="button" aria-label={`Remove ${t}`} onClick={() => set(tags.filter((x) => x !== t))}><Icon of="close" /></button></li>)}</ul>}
      <form className={styles.add} onSubmit={(e) => { e.preventDefault(); add(); }}>
        <Field label="Add a tag" value={typed} set={setTyped} disabled={full} placeholder={full ? "That's all ten" : "live music"} hint={`${tags.length} of ${P.MAX_TAGS}. Separate several with commas.`} />
        <button type="submit" className="btn outline sm" disabled={full || !typed.trim()}>Add</button>
      </form>
    </div>
  );
}
