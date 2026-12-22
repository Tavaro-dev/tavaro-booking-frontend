"use client";

import Link from "next/link";
import { useState } from "react";
import { eventMoney } from "@/lib/finance";
import * as P from "@/lib/publish";
import { sampleOrders } from "@/lib/sales";
import { loadSettings, saveSettings } from "@/lib/settings";
import { gstOn } from "@/lib/tax";
import * as T from "@/lib/tickets";
import type { Draft } from "./EventBuilder";
import { useStored } from "./useKept";
import b from "./builder.module.css";
import tix from "./tickets.module.css";
import opt from "./options.module.css";
import styles from "./payments.module.css";

/** Shown until Razorpay is connected. Only admins can open Settings. */
export function NotConnected({ admin }: { admin: boolean }) {
  const [settings] = useStored(loadSettings, saveSettings);
  if (!settings || settings.razorpay) return null;
  return <p className={styles.alert}>Guests can&apos;t pay yet, because Razorpay isn&apos;t connected. {admin ? <Link className={tix.link} href="/settings?tab=payments">Connect Razorpay</Link> : "Ask an admin to connect it."}</p>;
}

export function Payments({ d, admin, onGo }: { d: Draft; admin: boolean; onGo: (step: P.Step, tab?: string) => void }) {
  const p = d.pub;
  const [now] = useState(T.indiaNow);
  const paid = P.takesMoney(d);
  const live = P.stateOf(p, now) !== "draft";
  const money = eventMoney(d, now);
  const guestsPay = d.setup.tickets.some((t) => t.kind !== "free" && !t.coverFee);

  return (
    <div className={b.main}>
      <div className={opt.head}><h1 className="display-3">Payments and payouts</h1><p>How guests pay you, and when the money reaches your bank.</p></div>
      <div className={opt.cols}>
        <div className={opt.stack}>
          {paid ? <NotConnected admin={admin} /> : <p className={opt.note}>This event is free, so there is nothing to pay out.</p>}
          <section className={b.card}>
            <h2>Money from this event</h2>
            <dl className={styles.total}>
              <div><dt>Paid online by guests</dt><dd>{T.rupees(money.taken)}</dd></div>
              <div><dt>Refunded</dt><dd>{T.rupees(money.refunded)}</dd></div>
              <div><dt>Razorpay fees, with GST</dt><dd>{T.rupees(money.fees)}</dd></div>
              <div><dt>You keep</dt><dd>{T.rupees(money.kept)}</dd></div>
            </dl>
            {money.coming > 0 && <p className={opt.note}>{T.rupees(money.coming)} of this is still on its way to your bank.</p>}
            {d.options.tax.on && <p className={opt.note}>Includes {T.rupees(gstOn(d, live && p.sample ? sampleOrders(d, now, p.refunded) : []))} of GST that you need to pay to the government.</p>}
            {guestsPay && <p className={opt.note}>Guests pay the Razorpay fee on some of your tickets. It is added at checkout, so it isn&apos;t counted here.</p>}
            {live && p.sample && <p className={opt.note}>Worked out from sample sales.</p>}
            <p style={{ marginTop: 14 }}><Link className={tix.link} href="/finance">Payouts for all your events</Link></p>
          </section>

          <section className={b.card}>
            <h2>How guests pay</h2>
            <dl className={styles.facts}>
              <div><dt>Ways to pay</dt><dd>UPI, cards, net banking and wallets</dd></div>
              <div><dt>Payments handled by</dt><dd>Razorpay</dd></div>
              <div><dt>Currency</dt><dd>Indian rupees</dd></div>
              <div><dt>Reaches your bank</dt><dd>About two working days after each payment</dd></div>
            </dl>
          </section>
        </div>

        <aside className={opt.side}>
          <strong>How the money moves</strong>
          <ol className={styles.moves}><li>A guest pays when they book.</li><li>Razorpay takes its fee and sends the rest to your bank, about two working days later.</li><li>If you refund someone, it comes off your next payout.</li></ol>
          {paid && <p className={opt.note}>The money can arrive before the event, so keep enough aside for refunds.</p>}
          {paid && <button type="button" className={tix.link} onClick={() => onGo("publish", "refunds")}>Check your refund policy</button>}
        </aside>
      </div>
    </div>
  );
}
