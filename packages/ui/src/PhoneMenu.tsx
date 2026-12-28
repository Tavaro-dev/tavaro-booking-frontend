"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ThemeToggle } from "./ThemeToggle";
import styles from "./phonemenu.module.css";

/** Whether a link is for the page you are on. `also` lists extra path prefixes that count as this page. */
export const isOn = (path: string, href: string, also: string[] = []) => path === href || (href !== "/" && path.startsWith(href + "/")) || also.some((p) => path.startsWith(p));

/** The full-screen menu from the Tavaro site, for screens under 960px. */
export function PhoneMenu({ links, signOut }: { links: { href: string; label: string; also?: string[] }[]; signOut: () => Promise<void> }) {
  const path = usePathname();
  const box = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const close = () => box.current?.close();
  // Turning a tablet sideways brings the full navigation back, so the menu must not stay over it.
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 960px)");
    wide.addEventListener("change", close);
    return () => wide.removeEventListener("change", close);
  }, []);
  return (
    <>
      <button type="button" className={styles.toggle} aria-label="Open menu" aria-haspopup="dialog" aria-expanded={open} onClick={() => { box.current?.showModal(); setOpen(true); }}><span /><span /><span /></button>
      <dialog ref={box} className={styles.menu} aria-label="Menu" onClose={() => setOpen(false)}>
        <button type="button" className={styles.close} aria-label="Close menu" onClick={close}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg></button>
        <nav aria-label="Main">
          {links.map((i) => <Link key={i.href} href={i.href} aria-current={isOn(path, i.href, i.also) ? "page" : undefined} onClick={close}>{i.label}</Link>)}
        </nav>
        <div className={styles.sub}>
          <Link href="/account" className="nav-cta" aria-current={isOn(path, "/account") ? "page" : undefined} onClick={close}>Account</Link>
          <ThemeToggle className={`nav-cta outline ${styles.theme}`} textClass={styles.name} />
          <form action={signOut}><button type="submit" className="nav-cta outline">Sign out</button></form>
        </div>
      </dialog>
    </>
  );
}
