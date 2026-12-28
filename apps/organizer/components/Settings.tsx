"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import ui from "./ui.module.css";
import admin from "@tavaro/ui/admin.module.css";
import { SettingsPart } from "@tavaro/ui/Account";
import { sure } from "@tavaro/ui/sure";
import { feeOn } from "@/lib/finance";
import * as X from "@/lib/settings";
import * as Tax from "@/lib/tax";
import { newTicket, rupees } from "@/lib/tickets";
import { useFee } from "./Me";
import { Said } from "./screen";
import { RefundRules } from "./RefundRules";
import { Area, Check, Field, Radios, Problem } from "./fields";
import { useSettings } from "./TeamSettings";
import { changeSettingsAction } from "@/app/actions";
import styles from "./settings.module.css";

const TABS = [["profile", "Business"], ["team", "Team"], ["payments", "Payments"], ["refunds", "Refunds"], ["plan", "Plan"]] as const;
export type Tab = (typeof TABS)[number][0];
export const OFFLINE = "We couldn't reach the booking system, so nothing was saved. Please try again.";
type Edit = Partial<Pick<X.Settings, "org" | "refunds" | "coverFee" | "tax">>;

/** The heading and tabs. Team is the staff page, which works with real accounts. */
export function SettingsTop({ on, unsaved }: { on: Tab; unsaved?: boolean }) {
  const router = useRouter();
  return (
    <>
      <div className={admin.head}><h1 className="display-3">Settings</h1></div>
      <nav className={`${ui.tabs} ${styles.tabs}`} aria-label="Settings">
        {TABS.map(([v, t]) => (
          <Link key={v} href={v === "team" ? "/staff" : `/settings?tab=${v}`} aria-current={on === v ? "page" : undefined}
            onClick={async (e) => { if (v !== "team" || !unsaved) return; e.preventDefault(); if (await sure("Leave without saving?\nYour changes on this page will be lost.", "Leave", true)) router.push("/staff"); }}>{t}</Link>
        ))}
      </nav>
    </>
  );
}

export function Settings() {
  const rate = useFee();
  const asked = useSearchParams().get("tab");
  const tab = TABS.find(([v]) => v === asked && v !== "team")?.[0] ?? "profile";
  const saved = useSettings();
  const [edit, setEdit] = useState<Edit>({});
  const [tried, setTried] = useState(false);
  const [said, setSaid] = useState("");
  const [busy, setBusy] = useState(false);
  const s = { ...saved, ...edit };
  const unsaved = JSON.stringify(s) !== JSON.stringify(saved);
  useEffect(() => {
    if (!unsaved) return;
    const stop = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", stop);
    return () => window.removeEventListener("beforeunload", stop);
  }, [unsaved]);

  const top = <SettingsTop on={tab} unsaved={unsaved} />;
  const set = (part: Edit) => { setEdit({ ...edit, ...part }); setSaid(""); };
  const bad = { org: X.checkOrg(s.org) as Partial<Record<keyof X.Settings["org"], string>>, refunds: X.checkRefunds(s.refunds), tax: Tax.taxProblems(s.tax) };
  const problem = Object.keys(bad.org).length ? "Fix your business details on the Business tab." : Object.keys(bad.tax).length ? "Fix your GST details on the Payments tab." : bad.refunds;
  /** Sends only what was changed here, so a teammate's change to something else is kept. */
  const save = async () => {
    setTried(true);
    if (problem) return;
    setBusy(true);
    const { error } = await changeSettingsAction(edit).catch(() => ({ error: OFFLINE }));
    setBusy(false);
    setSaid(error ?? "Settings saved.");
    if (!error) { setEdit({}); setTried(false); }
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
          <Gst tax={s.tax} bad={tried ? bad.tax : {}} set={(part) => set({ tax: { ...s.tax, ...part } })} />
          <SettingsPart title="Payment fee" text={`Razorpay usually takes ${rate.percent}% of each payment, plus ${rate.gst}% GST on that fee. Your account may have a different rate, and foreign cards cost more. Free tickets have no fee.`}>
            <div className={styles.both}>
              <div className={styles.rules}>
                <Radios label="Who pays the fee" value={s.coverFee ? "me" : "guest"} set={(v) => set({ coverFee: v === "me" })} options={[["guest", "Guests pay", "Ticket price plus the Razorpay fee"], ["me", "I pay", "Guest pays the ticket price only"]]} />
                <p className={styles.small}>New tickets start with this, and you can change it on each one.</p>
              </div>
              <FeeSample mine={s.coverFee} />
            </div>
          </SettingsPart>
        </>}
        {tab === "refunds" && (
          <SettingsPart title="Policy for new events" text="New events start with these refund rules. You can change it for each event, and events you already made stay as they are.">
            <div className={styles.both}>
              <div className={styles.rules}>
                <RefundRules p={s.refunds} set={(part) => set({ refunds: { ...s.refunds, ...part } })} />
                <Problem text={bad.refunds} />
                {JSON.stringify(s.refunds) !== JSON.stringify(X.REFUNDS) && <button type="button" className={`${ui.link} ${styles.start}`} onClick={() => set({ refunds: X.REFUNDS })}>Go back to the usual policy</button>}
              </div>
              <Policy r={s.refunds} bad={!!bad.refunds} />
            </div>
          </SettingsPart>
        )}
        {tab === "plan" && <Plan />}
        {unsaved && (
          <div className={styles.bar}>
            <p role="alert">{tried && problem ? problem : "You have changes that aren't saved."}</p>
            <button type="button" className="btn outline sm" onClick={() => { setEdit({}); setTried(false); }}>Undo</button>
            <button type="button" className="btn solid sm" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save"}</button>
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
  return (
    <SettingsPart title="Your business" text={<>These details are for you and your team. Guests only see the email, when they reply to one of yours. Your bank account is in <Link className={ui.link} href="/settings?tab=payments">Payments</Link>, and the name and logo guests see are in <Link className={ui.link} href="/organizers">Organizers</Link>.</>}>
      <div className={styles.form}>
        <div><Field label="Business name" value={org.name} max={100} set={(name) => set({ name })} error={bad.name} /></div>
        <div><Field label="Phone" value={org.phone} max={20} set={(phone) => set({ phone })} error={bad.phone} /></div>
        <div><Field label="Email" value={org.email} max={100} set={(email) => set({ email })} placeholder="exp@tavaro.in" hint="On new events, guests' replies go here." error={bad.email} /></div>
        <Area label="Address" value={org.address} max={300} set={(address) => set({ address })} />
      </div>
    </SettingsPart>
  );
}

/* ---------- Payments ---------- */

const EXAMPLE = 800;
const WHY: Record<Tax.Sum["why"], string> = { "": "", off: "GST not charged", free: "Free, so no GST", small: "₹500 or less each, so no GST", unset: "Enter the rate first" };
function Gst({ tax, bad, set }: { tax: Tax.Tax; bad: ReturnType<typeof Tax.taxProblems>; set: (part: Partial<Tax.Tax>) => void }) {
  return (
    <SettingsPart title="GST" text="Charge GST on your tickets if you are registered for it. Turn GST on or off on each ticket.">
      <div className={styles.both}>
        <div className={styles.rules}>
          <Radios label="Do you need to charge GST?" value={tax.on ? "yes" : "no"} set={(v) => set({ on: v === "yes" })} options={[["no", "No, I don't need to charge GST"], ["yes", "Yes, I'm registered and need to charge GST"]]} />
          {tax.on && <>
            <div className={styles.gstFields}>
              <div><Field label="GSTIN" value={tax.gstin} max={15} set={(v) => set({ gstin: Tax.tidyGstin(v) })} hint={Tax.okGstin(tax.gstin) ? "The number looks right. Guests see it on their invoice." : "15 characters, as on your GST certificate."} error={bad.gstin} /></div>
              <div><Field label="Business name" value={tax.name} max={100} set={(name) => set({ name })} hint="As written on your GST certificate." error={bad.name} /></div>
              <div><Field label="GST rate, %" money value={tax.rate} set={(rate) => set({ rate })} hint="18% is usual for event tickets. Some sports events, such as the IPL, are charged 40%." error={bad.rate} /></div>
            </div>
            <Radios label="Who pays the GST?" value={tax.mode} set={(mode) => set({ mode })} options={[["add", "Add it to the ticket price", "Guests pay the ticket price plus GST"], ["include", "It's already in my ticket price", "Guests pay the ticket price, and GST comes out of what you earn"]]} />
            <Check label="This is a show or a sports event" hint="Concerts, music, dance, drama, circus, pageants, award shows and most sport have no GST when a ticket is ₹500 or less for each person. Leave this off for workshops, dinners, parties and conferences." on={tax.exempt} set={(exempt) => set({ exempt })} />
          </>}
          <p className={styles.small}>New events start with this. An event that is already on sale keeps the GST it has. To add it there, open the event, then Tickets, and turn it on for each ticket.</p>
          <p className={styles.small}>GST you collect is paid to you with your ticket money. You then file it and pay it to the government. If you&apos;re not sure, ask your accountant.</p>
        </div>
        <GstSample tax={tax} />
      </div>
    </SettingsPart>
  );
}
function GstSample({ tax }: { tax: Tax.Tax }) {
  const ticket = { ...newTicket("paid"), price: String(EXAMPLE), gst: true };
  const s = Tax.withTax(tax, ticket, EXAMPLE);
  return (
    <div className={styles.shown} aria-live="polite">
      <h3>On an {rupees(EXAMPLE)} ticket</h3>
      <dl>
        <div><dt>Ticket</dt><dd>{rupees(s.base)}</dd></div>
        <div><dt>GST</dt><dd>{s.gst ? rupees(s.gst) : WHY[s.why] || "Not charged"}</dd></div>
        <div><dt>Total</dt><dd>{rupees(s.total)}</dd></div>
      </dl>
    </div>
  );
}

/** What the choice means for one ticket. */
function FeeSample({ mine }: { mine: boolean }) {
  const fee = feeOn(EXAMPLE, useFee());
  return (
    <div className={styles.shown} aria-live="polite">
      <h3>On an {rupees(EXAMPLE)} ticket</h3>
      <dl>
        <div><dt>Ticket</dt><dd>{rupees(EXAMPLE)}</dd></div>
        <div><dt>Razorpay fee, with GST</dt><dd>{mine ? "Not added" : rupees(fee)}</dd></div>
        <div><dt>{mine ? "Final" : "Total"}</dt><dd>{rupees(mine ? EXAMPLE : EXAMPLE + fee)}</dd></div>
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
        <p className={styles.words}>Guests can ask for their money back until {days} {days === 1 ? "day" : "days"} before the event. You decide on each request.</p>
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
    <SettingsPart title="Your plan" text="There is nothing to choose or upgrade.">
      <div className={`${styles.shown} ${styles.plan}`}>
        <p className={styles.words}>Standard</p>
        <ul>{INCLUDED.map((x) => <li key={x}>{x}</li>)}</ul>
      </div>
    </SettingsPart>
    <SettingsPart title="Bills" text="Anything you owe Tavaro shows here."><p>No bills yet, so you don&apos;t need to add a card.</p></SettingsPart>
  </>
);
