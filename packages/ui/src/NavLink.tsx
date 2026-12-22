"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./admin.module.css";

/** Whether a link is for the page you are on. */
export const isOn = (path: string, href: string, also: string[] = []) => path === href || (href !== "/" && path.startsWith(href + "/")) || also.some((p) => path.startsWith(p));

/** A nav link that marks the page you are on. `also` lists extra path prefixes that count as this page. */
export function NavLink({ href, also, children }: { href: string; also?: string[]; children: React.ReactNode }) {
  const path = usePathname();
  return <Link href={href} className={styles.navlink} aria-current={isOn(path, href, also) ? "page" : undefined}>{children}</Link>;
}
