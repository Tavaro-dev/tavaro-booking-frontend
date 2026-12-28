"use client";

import { useState } from "react";
import { comingDates, datesOf, dayName, repeats, startOf } from "@/lib/dates";
import type { Draft } from "@/lib/draft";
import { profileOf } from "@/lib/settings";
import { waysOn, withTax } from "@/lib/tax";
import * as T from "@/lib/tickets";
import { Popup } from "./Popup";
import { Logo } from "./Settings";
import { useSettings } from "./TeamSettings";
import ui from "./ui.module.css";
import styles from "./builder.module.css";
import set from "./settings.module.css";
import tix from "./tickets.module.css";

const fmtDate = (iso: string) => (iso ? new Date(iso + "T12:00:00Z").toLocaleDateString("en-IN", { weekday: "short", day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }) : "");
const fmtTime = (t: string) => { const [h, m] = t.split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };

/** How the event page will look to guests, on a desktop or a phone. Built from what is typed so far. */
export function EventPreview({ d, start, onClose }: { d: Draft; start: string; onClose: () => void }) {
  const [phone, setPhone] = useState(false);
  const [now] = useState(T.indiaNow);
  const settings = useSettings();
  const by = profileOf(settings, d.pub.organizer);
  const links = by ? [by.website.replace(/^https?:\/\//, ""), by.instagram && `@${by.instagram}`, by.email].filter(Boolean) : [];
  const shown = d.setup.tickets.filter((t) => !t.hidden);
  const off = d.options.offline;
  const offline = shown.some((t) => t.kind === "paid" && (off.all || off.to.includes(t.id))) ? waysOn(off) : [];
  const hours = start && `${fmtTime(startOf(d, now).slice(11))}${d.endTime ? ` to ${fmtTime(d.endTime)}` : ""}`;
  const dates = repeats(d) ? comingDates(d, now) : [];
  const where = d.where === "venue" ? d.place : d.where === "online" ? "Online" : "To be announced";
  const missing = [!d.cover && "a cover photo", !d.title.trim() && "a title", !start && "a date", !d.overview.trim() && "an overview", !shown.length && "a ticket guests can see"].filter(Boolean);
  return (
    <Popup className={styles.dialog} onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }} aria-label="Event page preview">
      <div className={styles.pbar}>
        <strong>Preview</strong>
        <div className={ui.toggle} style={{ marginTop: 0 }} role="group" aria-label="Screen size">
          <button type="button" className={ui.tab} aria-pressed={!phone} onClick={() => setPhone(false)}>Desktop</button>
          <button type="button" className={ui.tab} aria-pressed={phone} onClick={() => setPhone(true)}>Phone</button>
        </div>
        <button type="button" className="btn solid sm" onClick={(e) => e.currentTarget.closest("dialog")!.close()}>Close preview</button>
      </div>
      {missing.length > 0 && <p className={styles.pnote}>Still missing: {missing.join(", ")}.</p>}
      <article className={styles.pframe} data-phone={phone ? "" : undefined}>
        <div className={styles.pcover} style={d.cover ? { backgroundImage: `url(${d.cover})` } : undefined}>{!d.cover && <span>Cover photo</span>}</div>
        <div className={styles.pbody}>
          <h2>{d.title.trim() || "Event title"}</h2>
          <p className={styles.plede}>{d.summary.trim() || "A short, clear sentence about your event."}</p>
          <dl className={styles.pfacts}>
            <div><dt>When</dt><dd>{!start ? "Date not set" : repeats(d) ? `${datesOf(d).length === 1 ? fmtDate(d.dates[0]) : `${dayName(d.dates[0], { day: "numeric", month: "short" })} to ${dayName(d.dates.at(-1)!, { day: "numeric", month: "short", year: "numeric" })}, on ${d.dates.length} dates`} · ${hours}` : d.type === "days" && d.endDate ? `${fmtDate(d.startDate)}, ${fmtTime(d.startTime)} to ${fmtDate(d.endDate)}${d.endTime && `, ${fmtTime(d.endTime)}`}` : `${fmtDate(d.startDate)} · ${hours}`}</dd></div>
            <div><dt>Where</dt><dd>{where || "Place not set"}</dd></div>
            {d.age && <div><dt>Age</dt><dd>{d.age}</dd></div>}
            {d.door && <div><dt>Doors</dt><dd>{d.door} minutes before start</dd></div>}
            {d.parking && <div><dt>Parking</dt><dd>{d.parking}</dd></div>}
          </dl>
          {d.overview.trim() && <><h3>About this event</h3><p style={{ whiteSpace: "pre-line" }}>{d.overview}</p></>}
          {d.lineup.length > 0 && <><h3>Lineup</h3><p>{d.lineup.join(" · ")}</p></>}
          {d.agenda.length > 0 && <><h3>Agenda</h3><ul className={styles.plist}>{d.agenda.map((a, i) => <li key={i}><b>{fmtTime(a.time)}</b> {a.title}</li>)}</ul></>}
          {d.faqs.length > 0 && <><h3>Questions</h3>{d.faqs.map((f, i) => <p key={i}><b>{f.q}</b><br />{f.a}</p>)}</>}
          {dates.length > 0 && <><h3>Choose a date</h3><ul className={styles.pdates}>{dates.slice(0, 8).map((x, i) => <li key={x} data-on={i ? undefined : ""}>{dayName(x, { weekday: "short" })}<b>{dayName(x, { day: "numeric" })}</b>{dayName(x, { month: "short" })}</li>)}</ul>{dates.length > 8 && <p>And {dates.length - 8} more {dates.length === 9 ? "date" : "dates"}</p>}</>}
          {shown.length > 0 && <><h3>Tickets</h3><ul className={tix.ptickets}>{shown.map((t) => {
            const price = T.shownPrice(t, d.setup, start, now);
            const tax = withTax(d.options.tax, t, price);
            return <li key={t.id}><span>{t.name}{tax.gst > 0 && <small>{d.options.tax.mode === "add" ? `plus ${T.rupees(tax.gst)} GST` : "GST included"}</small>}{t.description && <small>{t.description}</small>}{d.setup.showLeft && <small>{Number(t.quantity) - T.heldOf(d.setup, t.id)} left</small>}</span><span>{t.kind === "paid" && price < Number(t.price) ? <><s>{T.priceLabel(t)}</s> {T.rupees(price)}</> : T.priceLabel(t)}</span></li>;
          })}</ul>{offline.length > 0 && <p>You can also pay offline: {offline.map((w) => w.label.toLowerCase().replace("upi", "UPI")).join(", ")}.</p>}</>}
          <span className="btn solid sm" aria-disabled="true">{d.setup.button}</span>
          {d.pub.organizer.trim() && <><h3>Organized by</h3><div className={set.by}><Logo p={by ?? { name: d.pub.organizer, logo: "" }} /><div>
            <strong>{d.pub.organizer}</strong>
            {by?.bio && <p style={{ whiteSpace: "pre-line" }}>{by.bio}</p>}
            {links.length > 0 && <p>{links.join(" · ")}</p>}
          </div></div></>}
        </div>
      </article>
    </Popup>
  );
}
