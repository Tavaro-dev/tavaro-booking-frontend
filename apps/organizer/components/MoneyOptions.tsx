"use client";

import type { Options } from "@/lib/options";
import type { Step } from "@/lib/publish";
import * as T from "@/lib/tickets";
import * as X from "@/lib/tax";
import type { Draft } from "./EventBuilder";
import { Area, Check, Field, Radios, Switch } from "./TicketsStep";
import b from "./builder.module.css";
import opt from "./options.module.css";
import tix from "./tickets.module.css";
import styles from "./payments.module.css";

type Props = { d: Draft; onChange: (o: Options) => void };
const Problem = ({ text }: { text?: string }) => (text ? <p className={opt.warn}>{text}</p> : null);

function Which({ tickets, all, to, set, problem }: { tickets: T.Ticket[]; all: boolean; to: string[]; set: (x: { all?: boolean; to?: string[] }) => void; problem?: string }) {
  return (
    <div className={opt.space}>
      <Switch label="All paid tickets" on={all} set={(on) => set({ all: on })} />
      {!all && tickets.map((t) => <Check key={t.id} label={t.name} hint={T.priceLabel(t)} on={to.includes(t.id)} set={(on) => set({ to: on ? [...to, t.id] : to.filter((y) => y !== t.id) })} />)}
      <Problem text={problem} />
    </div>
  );
}

/* ---------- GST ---------- */

const WHY: Record<X.Sum["why"], string> = { "": "", off: "GST not charged", free: "Free, so no GST", small: "₹500 or less each, so no GST", unset: "Enter the rate first" };

export function TaxSettings({ d, onChange }: Props) {
  const x = d.options.tax;
  const set = (part: Partial<X.Tax>) => onChange({ ...d.options, tax: { ...x, ...part } });
  const bad = X.taxProblems(x);
  const paid = d.setup.tickets.filter((t) => t.kind === "paid");
  return (
    <div className={b.main}>
      <div className={opt.head}><h1 className="display-3">Tax settings</h1><p>Charge GST on your tickets if you are registered for it.</p></div>
      <section className={b.card}>
        <h2>Do you need to charge GST for this event?</h2>
        <div className={opt.space}><Radios label="GST for this event" value={x.on ? "yes" : "no"} set={(v) => set({ on: v === "yes" })} options={[["no", "No, I don't need to charge GST"], ["yes", "Yes, I'm registered and need to charge GST"]]} /></div>
        <p className={`${b.note} ${opt.space}`}>GST you collect is paid to you with your ticket money. You then file it and pay it to the government. If you&apos;re not sure, ask your accountant.</p>
      </section>
      {x.on && (
        <>
          <section className={b.card}>
            <h2>Your GST details</h2>
            <div className={`${opt.space} ${styles.gst}`}>
              <div><Field label="GSTIN" value={x.gstin} set={(v) => set({ gstin: v.toUpperCase() })} hint={bad.gstin ? undefined : "The number looks right. Guests see it on their invoice."} /><Problem text={bad.gstin} /></div>
              <div><Field label="Business name" value={x.name} max={100} set={(name) => set({ name })} hint="As written on your GST certificate." /><Problem text={bad.name} /></div>
              <div><Field label="GST rate, %" money value={x.rate} set={(rate) => set({ rate })} hint="18% is usual for event tickets. Some sports events, such as the IPL, are charged 40%." /><Problem text={bad.rate} /></div>
            </div>
          </section>
          <section className={b.card}>
            <h2>How GST is charged</h2>
            <div className={opt.space}>
              <Radios label="Who pays the GST?" value={x.mode} set={(mode) => set({ mode })} options={[["add", "Add it to the ticket price", "Guests pay the ticket price plus GST"], ["include", "It's already in my ticket price", "Guests pay the ticket price, and GST comes out of what you earn"]]} />
              <Check label="This event is a show or a sports event" hint="Concerts, music, dance, drama, circus, pageants, award shows and most sport have no GST when a ticket is ₹500 or less for each person. Leave this off for workshops, dinners, parties and conferences." on={x.exempt} set={(exempt) => set({ exempt })} />
            </div>
          </section>
          <section className={b.card}>
            <h2>Which tickets?</h2>
            <p className={`${b.note} ${opt.space}`}>Turn GST on or off on each ticket. Guests then see the ticket price and GST as separate amounts.</p>
            {paid.length ? <ul className={styles.sums}>{paid.map((t) => <li key={t.id}><span>{t.name}<small>{t.gst === false ? "GST off" : "GST on"}</small></span><strong>{t.gst === false ? "Off" : "On"}</strong></li>)}</ul> : <p className={`${b.note} ${opt.space}`}>You have no paid tickets yet.</p>}
          </section>
          <section className={b.card}>
            <h2>What guests will pay</h2>
            {paid.length ? (
              <ul className={styles.sums}>{paid.map((t) => {
                const s = X.withTax(x, t, Number(t.price));
                return <li key={t.id}><span>{t.name}<small>{s.gst ? `${T.rupees(s.base)} + ${T.rupees(s.gst)} GST` : WHY[s.why]}</small></span><strong>{T.rupees(s.total)}</strong></li>;
              })}</ul>
            ) : <p className={`${b.note} ${opt.space}`}>You have no paid tickets yet, so there is no GST to work out.</p>}
            <p className={`${b.note} ${opt.space}`}>Before any discounts. Donations and add-ons aren&apos;t included here, so ask your accountant about those.</p>
          </section>
        </>
      )}
    </div>
  );
}

/* ---------- Offline payments ---------- */

export function OfflinePayments({ d, onChange, onGo }: Props & { onGo: (step: Step, tab?: string) => void }) {
  const o = d.options.offline;
  const set = (part: Partial<X.Offline>) => onChange({ ...d.options, offline: { ...o, ...part } });
  const bad = X.offlineProblems(o);
  const on = X.waysOn(o);
  const paid = d.setup.tickets.filter((t) => t.kind === "paid");
  return (
    <div className={b.main}>
      <div className={opt.head}><h1 className="display-3">Offline payments</h1><p>Let guests book now and pay you directly. Paying online always stays available.</p></div>
      <div className={opt.cols}>
        <div className={opt.stack}>
          <section className={b.card}>
            <h2>How else can guests pay?</h2>
            {!paid.length && <p className={`${b.note} ${b.hint}`}>You have no paid tickets yet, so guests won&apos;t see these.</p>}
            <div className={opt.space}>
              {X.WAYS.map(({ way, label, hint, eg }) => {
                const w = o.ways[way];
                const put = (part: Partial<typeof w>) => set({ ways: { ...o.ways, [way]: { ...w, ...part } } });
                return (
                  <div key={way} className={styles.way}>
                    <Check label={label} hint={hint} on={w.on} set={(v) => put({ on: v })} />
                    {w.on && <Area label={way === "transfer" ? "Where to send the money" : "Instructions for guests (optional)"} value={w.note} max={300} set={(note) => put({ note })} placeholder={`For example: ${eg}`} />}
                    {w.on && way === "transfer" && <><Problem text={bad.note} /><p className={b.note}>This is a trial, so use made-up details for now.</p></>}
                    {w.on && way === "venue" && <p className={b.note}>Don&apos;t take ₹2 lakh or more in cash from one guest for an event. Income tax rules don&apos;t allow it.</p>}
                  </div>
                );
              })}
            </div>
          </section>
          {on.length > 0 && (
            <>
              {X.needsDays(o) && (
                <section className={b.card}>
                  <h2>Time to pay</h2>
                  <div className={`${opt.space} ${opt.narrow}`}><Field label="Hold unpaid places for, days" number value={o.days} set={(days) => set({ days })} hint="After this, or when the event starts, the place goes back on sale." /><Problem text={bad.days} /></div>
                  {o.ways.venue.on && <p className={`${b.note} ${opt.space}`}>Guests who pay at the venue keep their place until the event.</p>}
                </section>
              )}
              <section className={b.card}>
                <h2>Which tickets?</h2>
                <Which tickets={paid} all={o.all} to={o.to} set={set} problem={bad.to} />
              </section>
            </>
          )}
          <section className={b.card}>
            <h2>Good to know</h2>
            <ul className={styles.know}><li>This money comes straight to you, so it isn&apos;t part of your payouts.</li><li>You give any refunds for these bookings yourself.</li><li>Guests who pay ahead get their ticket once you mark them as paid. Guests paying at the venue get it right away, marked as unpaid.</li></ul>
          </section>
        </div>
        <aside className={opt.side} aria-label="What guests see">
          <strong>What guests see</strong>
          <ul className={styles.guest}>
            <li>Pay online<small>UPI, cards, net banking and wallets</small></li>
            {on.map(({ way, label }) => <li key={way}>{label}<small>{o.ways[way].note.trim()}</small><small>{way === "venue" ? "Pay when you arrive." : `Pay within ${bad.days ? "a few" : o.days} ${o.days.trim() === "1" ? "day" : "days"}.`}</small></li>)}
          </ul>
          {d.pub.liveAt && on.length > 0 && <button type="button" className={tix.link} style={{ marginTop: 14 }} onClick={() => onGo("offline", "bookings")}>See offline bookings</button>}
        </aside>
      </div>
    </div>
  );
}
