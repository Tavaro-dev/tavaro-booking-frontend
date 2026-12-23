// Global styles first: every CSS Module must load after them to override them.
import "@tavaro/ui/globals.css";
import type { Metadata } from "next";
import Link from "next/link";
import { Shell } from "@tavaro/ui/Shell";
import { OrganizerMenu } from "@/components/OrganizerMenu";
import { Sidebar } from "@/components/Sidebar";
import { ThemeToggle } from "@tavaro/ui/ThemeToggle";
import styles from "@tavaro/ui/admin.module.css";
import { maybeStaff } from "@/lib/session";

export const metadata: Metadata = { title: "Tavaro Organizer", robots: { index: false, follow: false } };

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const staff = await maybeStaff();
  return (
    <Shell paper="Tavaro Organizer">
      <header className="site-header nav-visible no-hero">
        <Link href="/" className="logo" aria-label="Tavaro Organizer home">
          <span className="logo-art" aria-hidden="true" />
        </Link>
        {staff ? <OrganizerMenu role={staff.role} /> : <ThemeToggle />}
      </header>
      <main className={`section on-dark ${styles.page}`}>
        {staff ? (
          <div className={styles.frame}>
            <aside className={`${styles.side} no-print`}><Sidebar name={staff.name} role={staff.role} /></aside>
            <div className={styles.content}><div className="container">{children}</div></div>
          </div>
        ) : <div className="container">{children}</div>}
      </main>
    </Shell>
  );
}
