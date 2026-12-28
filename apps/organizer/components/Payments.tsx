"use client";

import Link from "next/link";
import { useState } from "react";
import { eventMoney } from "@/lib/finance";
import * as P from "@/lib/publish";
import { gstOn } from "@/lib/tax";
import * as T from "@/lib/tickets";
import type { Draft } from "@/lib/draft";
import { useFee } from "./Me";
import { Head } from "./screen";
import ui from "./ui.module.css";
import styles from "./payments.module.css";

export function Payments({ d, onGo }: { d: Draft; onGo: (step: P.Step, tab?: string) => void }) {
  const [now] = useState(T.indiaNow);
  const paid = P.takesMoney(d);
  const money = eventMoney(d, now, useFee());
  const guestsPay = d.setup.tickets.some((t) => t.kind !== "free" && !t.coverFee);

  return (
    <div className={ui.main}>
      <Head title="Payments and payouts" text="How guests pay you, and when the money reaches your bank." />
      <div className={ui.cols}>
        <div className={ui.stack}>
          {!paid && <p className={ui.callout}>This event is free, so there is nothing to pay out.</p>}
          <section className={ui.card}>
            <h2>Money from this event</h2>
            <dl className={styles.total}>
              <div><dt>Paid online by guests</dt><dd>{T.rupees(money.taken)}</dd></div>
              <div><dt>Refunded</dt><dd>{T.rupees(money.refunded)}</dd></div>
              <div><dt>Razorpay fees, with GST</dt><dd>{T.rupees(money.fees)}</dd></div>
              <div><dt>You keep</dt><dd>{T.rupees(money.kept)}</dd></div>
            </dl>
            {money.coming > 0 && <p className={ui.callout}>{T.rupees(money.coming)} of this is still on its way to your bank.</p>}
            {d.options.tax.on && <p className={ui.callout}>Includes {T.rupees(gstOn(d, []))} of GST that you need to pay to the government.</p>}
            {guestsPay && <p className={ui.callout}>Guests pay the Razorpay fee on some of your tickets. It is added at checkout, so it isn&apos;t counted here.</p>}
            <p style={{ marginTop: 14 }}><Link className={ui.link} href="/finance">Payouts for all your events</Link></p>
          </section>

          <section className={ui.card}>
            <h2>How guests pay</h2>
            <dl className={styles.facts}>
              <div><dt>Ways to pay</dt><dd>UPI, cards, net banking and wallets</dd></div>
              <div><dt>Payments handled by</dt><dd>Razorpay</dd></div>
              <div><dt>Currency</dt><dd>Indian rupees</dd></div>
              <div><dt>Reaches your bank</dt><dd>About two working days after each payment</dd></div>
            </dl>
          </section>
        </div>

        <aside className={ui.aside}>
          <strong>How the money moves</strong>
          <ol className={styles.moves}><li>A guest pays when they book.</li><li>Razorpay takes its fee and sends the rest to your bank, about two working days later.</li><li>If you refund someone, it comes off your next payout.</li></ol>
          {paid && <p className={ui.callout}>The money can arrive before the event, so keep enough aside for refunds.</p>}
          {paid && <button type="button" className={ui.link} onClick={() => onGo("publish", "refunds")}>Check your refund policy</button>}
        </aside>
      </div>
    </div>
  );
}
