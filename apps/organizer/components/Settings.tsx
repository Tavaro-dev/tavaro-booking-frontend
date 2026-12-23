"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import admin from "@tavaro/ui/admin.module.css";
import { sure } from "@tavaro/ui/sure";
import { feeOn, FEE, FEE_GST } from "@/lib/finance";
import * as X from "@/lib/settings";
import { rupees } from "@/lib/tickets";
import { Said } from "./GuestPages";
import { RefundRules } from "./PublishStep";
import { Area, Field, Radios } from "./TicketsStep";
import { FULL, useStored } from "./useKept";
import opt from "./options.module.css";
import tix from "./tickets.module.css";
import styles from "./settings.module.css";

const TABS = [["profile", "Business"], ["team", "Team"], ["payments", "Payments"], ["refunds", "Refunds"], ["plan", "Plan"]] as const;
export type Tab = (typeof TABS)[number][0];
type Edit = Partial<Pick<X.Settings, "org" | "refunds" | "coverFee">>;

/** One subject: what it is on the left, what to do about it on the right. */
export const Part = ({ title, text, children }: { title: React.ReactNode; text: React.ReactNode; children: React.ReactNode }) => (
  <section className={styles.part}><header><h2>{title}</h2><p>{text}</p></header><div>{children}</div></section>
);

/** The heading and tabs. Team is the staff page, which works with real accounts. */
export function SettingsTop({ on, unsaved, tag = true }: { on: Tab; unsaved?: boolean; tag?: boolean }) {
  const router = useRouter();
  return (
    <>
      <div className={admin.head}><h1 className="display-3">Settings{tag && <span className={admin.sample}>Saved in this browser</span>}</h1></div>
      <nav className={`${tix.tabs} ${styles.tabs}`} aria-label="Settings">
        {TABS.map(([v, t]) => (
          <Link key={v} href={v === "team" ? "/staff" : `/settings?tab=${v}`} aria-current={on === v ? "page" : undefined}
            onClick={async (e) => { if (v !== "team" || !unsaved) return; e.preventDefault(); if (await sure("Leave without saving?\nYour changes on this page will be lost.", "Leave", true)) router.push("/staff"); }}>{t}</Link>
        ))}
      </nav>
    </>
  );
}

export function Settings() {
  const asked = useSearchParams().get("tab");
  const tab = TABS.find(([v]) => v === asked && v !== "team")?.[0] ?? "profile";
  const [saved, setSaved] = useStored(X.loadSettings, X.saveSettings);
  const [edit, setEdit] = useState<Edit>({});
  const [tried, setTried] = useState(false);
  const [said, setSaid] = useState("");
  const s = saved && { ...saved, ...edit };
  const unsaved = !!saved && JSON.stringify(s) !== JSON.stringify(saved);
  useEffect(() => {
    if (!unsaved) return;
    const stop = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", stop);
    return () => window.removeEventListener("beforeunload", stop);
  }, [unsaved]);

  const top = <SettingsTop on={tab} unsaved={unsaved} />;
  if (!s) return top;
  const set = (part: Edit) => { setEdit({ ...edit, ...part }); setSaid(""); };
  const bad = { org: X.checkOrg(s.org) as Partial<Record<keyof X.Settings["org"], string>>, refunds: X.checkRefunds(s.refunds) };
  const problem = Object.keys(bad.org).length ? "Fix your business details on the Business tab." : bad.refunds;
  /** Writes over what is stored now, so a change from another tab is kept. */
  const write = (change: (x: X.Settings) => X.Settings, text: string) => {
    try { setSaved(change(X.loadSettings())); setSaid(text); return true; } catch { setSaid(FULL); return false; }
  };
  const save = () => {
    setTried(true);
    if (!problem && write((x) => ({ ...x, ...edit }), "Settings saved.")) { setEdit({}); setTried(false); }
  };

  return (
    <>
      {top}
      <div className={styles.page}>
        <Said text={said} />
        {tab === "profile" && (
          <Business org={s.org} bad={tried ? bad.org : {}} set={(part) => set({ org: { ...s.org, ...part } })} />
        )}
        {tab === "payments" && <>
          <Razorpay on={s.razorpay} set={(razorpay) => write((x) => ({ ...x, razorpay }), razorpay ? "Razorpay is marked as connected." : "Razorpay is marked as not connected.")} />
          <Part title="Payment fee" text={`Razorpay usually takes ${FEE * 100}% of each payment, plus ${FEE_GST * 100}% GST on that fee. Your account may have a different rate, and foreign cards cost more. Free tickets have no fee.`}>
            <div className={styles.both}>
              <div className={styles.rules}>
                <Radios label="Who pays the fee" value={s.coverFee ? "me" : "guest"} set={(v) => set({ coverFee: v === "me" })} options={[["guest", "Guests pay", "Added to the ticket price at checkout"], ["me", "I pay", "Taken out of your ticket money"]]} />
                <p className={styles.small}>New tickets start with this, and you can change it on each one.</p>
              </div>
              <Receipt mine={s.coverFee} />
            </div>
          </Part>
        </>}
        {tab === "refunds" && (
          <Part title="Policy for new events" text="New events start with these refund rules. You can change it for each event, and events you already made stay as they are.">
            <div className={styles.both}>
              <div className={styles.rules}>
                <RefundRules p={s.refunds} set={(part) => set({ refunds: { ...s.refunds, ...part } })} />
                {bad.refunds && <p className={opt.warn} role="alert">{bad.refunds}</p>}
                {JSON.stringify(s.refunds) !== JSON.stringify(X.REFUNDS) && <button type="button" className={`${tix.link} ${styles.start}`} onClick={() => set({ refunds: X.REFUNDS })}>Go back to the usual policy</button>}
              </div>
              <Policy r={s.refunds} bad={!!bad.refunds} />
            </div>
          </Part>
        )}
        {tab === "plan" && <Plan />}
        {unsaved && (
          <div className={styles.bar}>
            <p role="alert">{tried && problem ? problem : "You have changes that aren't saved."}</p>
            <button type="button" className="btn outline sm" onClick={() => { setEdit({}); setTried(false); }}>Undo</button>
            <button type="button" className="btn solid sm" onClick={save}>Save</button>
          </div>
        )}
      </div>
    </>
  );
}

/* ---------- Business ---------- */

export const Logo = ({ p }: { p: Pick<X.Profile, "name" | "logo"> }) => p.logo
  ? <span className={styles.logo} style={{ backgroundImage: `url(${p.logo})` }} role="img" aria-label={`${p.name} logo`} />
  : <span className={styles.logo} aria-hidden="true">{(p.name.trim()[0] ?? "?").toUpperCase()}</span>;

function Business({ org, bad, set }: { org: X.Settings["org"]; bad: Partial<Record<keyof X.Settings["org"], string>>; set: (part: Partial<X.Settings["org"]>) => void }) {
  const why = (k: keyof X.Settings["org"]) => bad[k] && <p className={opt.warn}>{bad[k]}</p>;
  return (
    <Part title="Your business" text={<>These details are for you and your team. Guests only see the email, when they reply to one of yours. Your bank account is in <Link className={tix.link} href="/settings?tab=payments">Payments</Link>, and the name and logo guests see are in <Link className={tix.link} href="/organizers">Organizers</Link>.</>}>
      <div className={styles.form}>
        <div><Field label="Business name" value={org.name} max={100} set={(name) => set({ name })} />{why("name")}</div>
        <div><Field label="Phone" value={org.phone} max={20} set={(phone) => set({ phone })} />{why("phone")}</div>
        <div><Field label="Email" value={org.email} max={100} set={(email) => set({ email })} placeholder="exp@tavaro.in" hint="On new events, guests' replies go here." />{why("email")}</div>
        <Area label="Address" value={org.address} max={300} set={(address) => set({ address })} />
      </div>
    </Part>
  );
}

/* ---------- Payments ---------- */

const EXAMPLE = 800;
/** Keys are never typed here: they belong on the server. */
function Razorpay({ on, set }: { on: boolean; set: (on: boolean) => void }) {
  return (
    <Part title={on ? "Razorpay is connected" : "Connect Razorpay"} text={on ? "Guests pay through Razorpay. It sends the money to the bank account saved in your Razorpay account, so you change your bank details there." : "Guests can't pay yet. Razorpay takes their payments and sends the money to your bank. Do these steps once."}>
      {!on && (
        <ol className={styles.steps}>
          <li><strong>Open a Razorpay account</strong><span>Razorpay asks for your business papers and bank account, then checks them.</span></li>
          <li><strong>Add the test keys to the booking server</strong><span>Whoever runs booking-backend puts them on that server. Don&apos;t send keys in a message or type them on this page.</span></li>
          <li><strong>Turn on payment updates</strong><span>In Razorpay, add this webhook address for the event payment.captured:</span><code>https://booking-api.tavaro.in/api/v1/payments/webhooks/razorpay</code></li>
          <li><strong>Make a test booking</strong><span>If it shows as paid, swap the test keys for the live ones.</span></li>
        </ol>
      )}
      <div className={styles.links}>
        {!on && <button type="button" className="btn solid sm" onClick={() => set(true)}>Mark as connected</button>}
        <a className="btn outline sm" href="https://dashboard.razorpay.com" target="_blank" rel="noreferrer">Open Razorpay</a>
        {on && <button type="button" className={tix.link} onClick={() => set(false)}>Mark as not connected</button>}
      </div>
      <p className={styles.small}>You mark this yourself for now. It will update by itself once the booking system is connected.</p>
    </Part>
  );
}

/** What the choice means for one ticket. */
function Receipt({ mine }: { mine: boolean }) {
  const fee = feeOn(EXAMPLE);
  return (
    <div className={styles.shown} aria-live="polite">
      <h3>On an {rupees(EXAMPLE)} ticket</h3>
      <dl>
        <div><dt>Guest pays</dt><dd>{rupees(mine ? EXAMPLE : EXAMPLE + fee)}</dd></div>
        <div><dt>Razorpay takes, with GST</dt><dd>{rupees(fee)}</dd></div>
        <div><dt>You get</dt><dd>{rupees(mine ? EXAMPLE - fee : EXAMPLE)}</dd></div>
      </dl>
    </div>
  );
}

/* ---------- Refunds ---------- */

/** The policy as guests would hear it. */
function Policy({ r, bad }: { r: X.Refunds; bad: boolean }) {
  const days = Number(r.refundDays);
  const late = Math.min(72, Math.max(16, (days / (days + 30)) * 100)); // not to scale: one day has to be seen, and 90 has to fit
  return (
    <div className={styles.shown} aria-live="polite">
      <h3>What this means</h3>
      {r.refunds !== "yes" ? <p className={styles.words}>Guests can&apos;t get their money back.</p> : bad ? <p className={styles.words}>Choose how many days before the event guests can ask.</p> : <>
        <p className={styles.words}>Guests can ask for their money back until {days} {days === 1 ? "day" : "days"} before the event. {r.review === "auto" ? "They get it automatically." : "You decide on each request."}</p>
        <div className={styles.line} aria-hidden="true"><span style={{ flexBasis: `${100 - late}%` }}>Can ask</span><span style={{ flexBasis: `${late}%` }}>Too late</span></div>
        <p className={styles.ends} aria-hidden="true"><span>They book</span><span>Event day</span></p>
      </>}
      <p>If you cancel an event, you still owe every guest a refund. Razorpay keeps its fee each time.</p>
    </div>
  );
}

/* ---------- Plan ---------- */

// DUMMY DATA: Tavaro has one plan. Billing comes with the backend, if there is ever something to bill.
const INCLUDED = ["Event pages, tickets and add-ons", "Guest lists, emails and check-in", "Reports, analytics and payouts", "Team accounts and the scanner app"];
const Plan = () => (
  <>
    <Part title={<>Your plan<span className={admin.sample}>Sample data</span></>} text="There is nothing to choose or upgrade.">
      <div className={`${styles.shown} ${styles.plan}`}>
        <p className={styles.words}>Standard</p>
        <ul>{INCLUDED.map((x) => <li key={x}>{x}</li>)}</ul>
      </div>
    </Part>
    <Part title="Bills" text="Anything you owe Tavaro shows here."><p>No bills yet, so you don&apos;t need to add a card.</p></Part>
  </>
);
