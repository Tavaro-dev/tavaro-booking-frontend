"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { isOn } from "./PhoneMenu";
import { ThemeToggle } from "./ThemeToggle";
import styles from "./sidebar.module.css";

/* One set, drawn the same size and weight (Lucide, ISC licence). */
const I = {
  dashboard: <path d="M4 3h5a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM15 3h5a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM15 12h5a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1zM4 16h5a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1z" />,
  events: <path d="M8 2v4M16 2v4M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM3 10h18" />,
  bookings: <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2zM13 5v2M13 11v2M13 17v2" />,
  customers: <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />,
  organizers: <path d="M4 6h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM16 6V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2M22 13a18.15 18.15 0 0 1-20 0M12 12h.01" />,
  finance: <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />,
  reports: <path d="M3 3v16a2 2 0 0 0 2 2h16M8 17v-3M13 17V5M18 17V9" />,
  settings: <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" />,
  out: <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />,
  collapse: <path d="M15 18l-6-6 6-6" />,
};

export type Item = { href: string; label: string; icon: keyof typeof I; also?: string[] };
export type Group = { title?: string; items: Item[] };
export type Menu = { app: string; staff: { name: string; role: string }; groups: Group[]; signOut: () => Promise<void> };

const initials = (name: string) => name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();

/** The menu beside the page in the organizer and the scanner. Each app gives its own links, in groups; the last group sits at the bottom. */
export function Sidebar({ app, staff: { name, role }, groups, signOut }: Menu) {
  const path = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    setCollapsed(localStorage.getItem("tavaro-side") === "collapsed"); // eslint-disable-line react-hooks/set-state-in-effect -- restores the saved choice after hydration
  }, []);
  const flip = () => { setCollapsed(!collapsed); localStorage.setItem("tavaro-side", collapsed ? "open" : "collapsed"); };

  return (
    <div className={styles.bar} data-collapsed={collapsed ? "" : undefined}>
      <div className={styles.top}>
        <Link href="/" className={styles.brand} aria-label={`Tavaro ${app} home`}><span className="logo-art" aria-hidden="true" /></Link>
        <button type="button" className={styles.fold} onClick={flip} aria-expanded={!collapsed} aria-label={collapsed ? "Expand menu" : "Collapse menu"} title={collapsed ? "Expand menu" : "Collapse menu"}>
          <svg viewBox="0 0 24 24" aria-hidden="true">{I.collapse}</svg>
        </button>
      </div>
      <nav aria-label="Main">
        {groups.map((g, n) => (
          <div key={n} className={styles.group} role="group" aria-label={g.title}>
            {g.title && <p className={styles.title} aria-hidden="true"><span>{g.title}</span></p>}
            {g.items.map((i) => (
              <Link key={i.href} href={i.href} className={styles.item} aria-current={isOn(path, i.href, i.also) ? "page" : undefined} aria-label={i.label} title={collapsed ? i.label : undefined}>
                <svg viewBox="0 0 24 24" aria-hidden="true">{I[i.icon]}</svg>
                <span className={styles.text}>{i.label}</span>
              </Link>
            ))}
          </div>
        ))}
      </nav>
      <div className={styles.foot}>
        <ThemeToggle className={styles.item} textClass={styles.text} />
        <Link href="/account" className={styles.pass} aria-current={isOn(path, "/account") ? "page" : undefined} aria-label={`Your account, ${name}`} title={collapsed ? "Your account" : undefined}>
          <span className={styles.stub} aria-hidden="true">{initials(name)}</span>
          <span className={styles.who}><strong>{name}</strong><span>{role}</span></span>
        </Link>
        <form action={signOut}>
          <button type="submit" className={styles.item} aria-label="Sign out" title={collapsed ? "Sign out" : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true">{I.out}</svg><span className={styles.text}>Sign out</span>
          </button>
        </form>
      </div>
    </div>
  );
}
