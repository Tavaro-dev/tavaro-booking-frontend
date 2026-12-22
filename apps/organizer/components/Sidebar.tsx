"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { isOn } from "@tavaro/ui/NavLink";
import { ThemeToggle } from "@tavaro/ui/ThemeToggle";
import type { Role } from "@tavaro/core/rules";
import { ROLES } from "@/lib/roles";
import { signOutAction } from "@/app/actions";
import styles from "./sidebar.module.css";

const I = {
  dashboard: <path d="M4 4h6v7H4zM14 4h6v4h-6zM14 12h6v8h-6zM4 15h6v5H4z" />,
  events: <path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M8 14h2M12 14h2M8 17h2" />,
  bookings: <path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" />,
  customers: <path d="M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-3.5 2.9-6 6.5-6s6.5 2.5 6.5 6M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.4c2 .7 3.5 2.4 3.5 5.6" />,
  organizers: <path d="M5 8h14v13H5zM12 8V3M9 3h6M12 14.8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8.5 18.6c.6-1.5 1.9-2.2 3.5-2.2s2.9.7 3.5 2.2" />,
  finance: <path d="M3 9l9-5 9 5zM5 9v8M10 9v8M14 9v8M19 9v8M3 20h18M4 17h16" />,
  reports: <path d="M4 20h16M6 20v-7h3v7M11 20V5h3v15M16 20v-10h3v10" />,
  settings: <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />,
  out: <path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9" />,
  collapse: <path d="M14 6l-6 6 6 6" />,
};

type Item = { href: string; label: string; icon: keyof typeof I; also?: string[] };

/** The main pages, grouped by job: today, the events and their people, the money, and setup. Account has its own place in each menu. */
export const groups = (admin: boolean): Item[][] => [
  [{ href: "/dashboard", label: "Dashboard", icon: "dashboard" }],
  [
    { href: "/", label: "Events", icon: "events", also: ["/events"] },
    { href: "/bookings", label: "Bookings", icon: "bookings" },
    { href: "/customers", label: "Customers", icon: "customers" },
    { href: "/organizers", label: "Organizers", icon: "organizers" },
  ],
  [
    { href: "/finance", label: "Finance", icon: "finance" },
    { href: "/reports", label: "Reports", icon: "reports" },
  ],
  admin ? [{ href: "/settings", label: "Settings", icon: "settings", also: ["/staff"] }] : [],
];

const initials = (name: string) => name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();

export function Sidebar({ name, role }: { name: string; role: Role }) {
  const path = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    setCollapsed(localStorage.getItem("tavaro-side") === "collapsed"); // eslint-disable-line react-hooks/set-state-in-effect -- restores the saved choice after hydration
  }, []);
  const flip = () => { setCollapsed(!collapsed); localStorage.setItem("tavaro-side", collapsed ? "open" : "collapsed"); };

  return (
    <div className={styles.bar} data-collapsed={collapsed ? "" : undefined}>
      <div className={styles.top}>
        <Link href="/" className={styles.brand} aria-label="Tavaro Organizer home"><span className="logo-art" aria-hidden="true" /></Link>
        <button type="button" className={styles.fold} onClick={flip} aria-expanded={!collapsed} aria-label={collapsed ? "Expand menu" : "Collapse menu"} title={collapsed ? "Expand menu" : "Collapse menu"}>
          <svg viewBox="0 0 24 24" aria-hidden="true">{I.collapse}</svg>
        </button>
      </div>
      <nav aria-label="Main">
        {groups(role === "admin").map((g, n) => (
          <div key={n} className={styles.group}>
            {g.map((i) => (
              <Link key={i.href} href={i.href} className={styles.item} aria-current={isOn(path, i.href, i.also) ? "page" : undefined} aria-label={i.label} title={collapsed ? i.label : undefined}>
                <svg viewBox="0 0 24 24" aria-hidden="true">{I[i.icon]}</svg>
                <span className={styles.text}>{i.label}</span>
              </Link>
            ))}
          </div>
        ))}
      </nav>
      <div className={styles.foot}>
        <Link href="/account" className={styles.pass} aria-current={isOn(path, "/account") ? "page" : undefined} aria-label={`Your account, ${name}`} title={collapsed ? "Your account" : undefined}>
          <span className={styles.stub} aria-hidden="true">{initials(name)}</span>
          <span className={styles.who}><strong>{name}</strong><span>{ROLES[role]}</span></span>
        </Link>
        <div className={styles.tools}>
          <form action={signOutAction}>
            <button type="submit" className={styles.item} aria-label="Sign out" title={collapsed ? "Sign out" : undefined}>
              <svg viewBox="0 0 24 24" aria-hidden="true">{I.out}</svg><span className={styles.text}>Sign out</span>
            </button>
          </form>
          <ThemeToggle className={styles.theme} />
        </div>
      </div>
    </div>
  );
}
