"use client";

import Link from "next/link";
import { loadSettings, mainProfile, saveSettings } from "@/lib/settings";
import { useStored } from "./useKept";
import styles from "./home.module.css";

export function Checklist({ admin, onSale }: { admin: boolean; onSale: boolean }) {
  const [settings, save] = useStored(loadSettings, saveSettings);
  if (!settings) return null;
  const me = mainProfile(settings);
  const items = [
    { done: onSale, title: "Put an event on sale", text: "Publish an event so people can book it.", href: "/events/build" },
    ...(admin ? [{ done: !!me.logo && !!me.bio, title: "Set up your organizer profile", text: "Add your name, logo and a short bio.", href: `/organizers?id=${me.id}` }, { done: settings.razorpay, title: "Connect Razorpay", text: "It takes the payments and sends you the money.", href: "/settings?tab=payments" }] : []),
  ];
  const left = items.filter((c) => !c.done).length;
  if (left === 0) {
    return settings.readySeen ? null : (
      <section className={`${styles.card} ${styles.setup}`} role="status">
        <h2>You&apos;re ready to sell</h2>
        <p className={styles.note}>Everything is set up. Share your event link so people can start booking.</p>
        <button type="button" className={`btn outline sm ${styles.got}`} onClick={() => save({ ...loadSettings(), readySeen: true })}>Got it</button>
      </section>
    );
  }
  return (
    <section className={`${styles.card} ${styles.setup}`}>
      <h2>Finish setting up</h2>
      <p className={styles.note}>{items.length - left} of {items.length} done</p>
      <ul className={styles.todo}>
        {items.map((c) => (
          <li key={c.title} data-done={c.done ? "" : undefined}>
            <span className={styles.tick} aria-hidden="true">{c.done ? "✓" : ""}</span>
            {c.done ? <span>{c.title}<span className={styles.sr}>, done</span></span> : <Link href={c.href}>{c.title}<small>{c.text}</small></Link>}
          </li>
        ))}
      </ul>
    </section>
  );
}
