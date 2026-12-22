// Global styles first: every CSS Module must load after them to override them.
import "@tavaro/ui/globals.css";
import type { Metadata } from "next";
import Link from "next/link";
import { Shell } from "@tavaro/ui/Shell";
import { ThemeToggle } from "@tavaro/ui/ThemeToggle";
import styles from "@tavaro/ui/admin.module.css";
import { maybeStaff } from "@/lib/session";
import { signOutAction } from "./actions";

export const metadata: Metadata = { title: "Tavaro Organizer", robots: { index: false, follow: false } };

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const staff = await maybeStaff();
  return (
    <Shell>
      <header className="site-header nav-visible no-hero">
        <Link href="/" className="logo" aria-label="Tavaro Organizer home">
          <span className="logo-art" aria-hidden="true" />
        </Link>
        <nav className={styles.nav}>
          {staff && (
            <>
              <Link href="/">Events</Link>
              {staff.role === "admin" && <Link href="/staff">Staff</Link>}
              <Link href="/account">Account</Link>
              <form action={signOutAction}>
                <button type="submit" className={styles.link}>Sign out</button>
              </form>
            </>
          )}
          <ThemeToggle />
        </nav>
      </header>
      <main className={`section on-dark ${styles.page}`}>
        <div className="container">{children}</div>
      </main>
    </Shell>
  );
}
