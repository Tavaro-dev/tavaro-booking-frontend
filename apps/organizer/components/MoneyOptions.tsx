"use client";

import type { Options } from "@/lib/options";
import type { Step } from "@/lib/publish";
import * as T from "@/lib/tickets";
import * as X from "@/lib/tax";
import type { Draft } from "@/lib/draft";
import { Area, Check, Field, Switch, Problem } from "./fields";
import { Head } from "./screen";
import ui from "./ui.module.css";
import styles from "./payments.module.css";

type Props = { d: Draft; onChange: (o: Options) => void };

function Which({ tickets, all, to, set, problem }: { tickets: T.Ticket[]; all: boolean; to: string[]; set: (x: { all?: boolean; to?: string[] }) => void; problem?: string }) {
  return (
    <div className={ui.space}>
      <Switch label="All paid tickets" on={all} set={(on) => set({ all: on })} />
      {!all && tickets.map((t) => <Check key={t.id} label={t.name} hint={T.priceLabel(t)} on={to.includes(t.id)} set={(on) => set({ to: on ? [...to, t.id] : to.filter((y) => y !== t.id) })} />)}
      <Problem text={problem} />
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
    <div className={ui.main}>
      <Head title="Offline payments" text="Let guests book now and pay you directly. Paying online always stays available." />
      <p className={ui.callout}>Guests can&apos;t choose these yet, so they all pay online. What you set here is kept for when they can. If someone pays you directly, open Bookings and use Add booking.</p>
      <div className={ui.cols}>
        <div className={ui.stack}>
          <section className={ui.card}>
            <h2>How else can guests pay?</h2>
            {!paid.length && <p className={`${ui.note} ${ui.hint}`}>You have no paid tickets yet, so guests won&apos;t see these.</p>}
            <div className={ui.space}>
              {X.WAYS.map(({ way, label, hint, eg }) => {
                const w = o.ways[way];
                const put = (part: Partial<typeof w>) => set({ ways: { ...o.ways, [way]: { ...w, ...part } } });
                return (
                  <div key={way} className={styles.way}>
                    <Check label={label} hint={hint} on={w.on} set={(v) => put({ on: v })} />
                    {w.on && <Area label={way === "transfer" ? "Where to send the money" : "Instructions for guests (optional)"} value={w.note} max={300} set={(note) => put({ note })} placeholder={`For example: ${eg}`} error={way === "transfer" && bad.note} />}
                    {w.on && way === "transfer" && <p className={ui.note}>This is a trial, so use made-up details for now.</p>}
                    {w.on && way === "venue" && <p className={ui.note}>Don&apos;t take ₹2 lakh or more in cash from one guest for an event. Income tax rules don&apos;t allow it.</p>}
                  </div>
                );
              })}
            </div>
          </section>
          {on.length > 0 && (
            <>
              {X.needsDays(o) && (
                <section className={ui.card}>
                  <h2>Time to pay</h2>
                  <div className={`${ui.space} ${ui.narrow}`}><Field label="Hold unpaid places for, days" number value={o.days} set={(days) => set({ days })} hint="After this, or when the event starts, the place goes back on sale." error={bad.days} /></div>
                  {o.ways.venue.on && <p className={`${ui.note} ${ui.space}`}>Guests who pay at the venue keep their place until the event.</p>}
                </section>
              )}
              <section className={ui.card}>
                <h2>Which tickets?</h2>
                <Which tickets={paid} all={o.all} to={o.to} set={set} problem={bad.to} />
              </section>
            </>
          )}
          <section className={ui.card}>
            <h2>Good to know</h2>
            <ul className={styles.know}><li>This money comes straight to you, so it isn&apos;t part of your payouts.</li><li>You give any refunds for these bookings yourself.</li><li>Guests who pay ahead get their ticket once you mark them as paid. Guests paying at the venue get it right away, marked as unpaid.</li></ul>
          </section>
        </div>
        <aside className={ui.aside} aria-label="What guests see">
          <strong>What guests see</strong>
          <ul className={styles.guest}>
            <li>Pay online<small>UPI, cards, net banking and wallets</small></li>
            {on.map(({ way, label }) => <li key={way}>{label}<small>{o.ways[way].note.trim()}</small><small>{way === "venue" ? "Pay when you arrive." : `Pay within ${bad.days ? "a few" : o.days} ${o.days.trim() === "1" ? "day" : "days"}.`}</small></li>)}
          </ul>
          {d.pub.liveAt && on.length > 0 && <button type="button" className={ui.link} style={{ marginTop: 14 }} onClick={() => onGo("offline", "bookings")}>See offline bookings</button>}
        </aside>
      </div>
    </div>
  );
}
