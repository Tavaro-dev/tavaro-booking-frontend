// Global styles first: every CSS Module must load after them to override them.
import "@tavaro/ui/globals.css";
import type { Metadata } from "next";
import Link from "next/link";
import { Shell } from "@tavaro/ui/Shell";
import { NavLink } from "@tavaro/ui/NavLink";
import { PhoneMenu } from "@tavaro/ui/PhoneMenu";
import { ThemeToggle } from "@tavaro/ui/ThemeToggle";
import styles from "@tavaro/ui/admin.module.css";
import { maybeStaff } from "@/lib/session";
import { signOutAction } from "./actions";

export const metadata: Metadata = { title: "Tavaro Gate", robots: { index: false, follow: false } };

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const staff = await maybeStaff();
  return (
    <Shell paper="Tavaro Gate">
      <header className="site-header nav-visible no-hero">
        <Link href="/" className="logo" aria-label="Tavaro Gate home">
          <span className="logo-art" aria-hidden="true" />
        </Link>
        {staff ? (
          <>
            <nav className={`${styles.nav} ${styles.wide}`}>
              <NavLink href="/" also={["/scan"]}>Dates</NavLink>
              <NavLink href="/account">Account</NavLink>
              <form action={signOutAction}>
                <button type="submit" className={styles.link}>Sign out</button>
              </form>
              <ThemeToggle />
            </nav>
            <PhoneMenu links={[{ href: "/", label: "Dates", also: ["/scan"] }]} signOut={signOutAction} />
          </>
        ) : <ThemeToggle />}
      </header>
      <main className={`section on-dark ${styles.page}`}>
        <div className="container">{children}</div>
      </main>
    </Shell>
  );
}
