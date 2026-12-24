"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { OrganizerMenu } from "@/components/OrganizerMenu";
import { Sidebar } from "@/components/Sidebar";
import { ThemeToggle } from "@tavaro/ui/ThemeToggle";
import type { Role } from "@tavaro/core/rules";
import styles from "@tavaro/ui/admin.module.css";

/** The signed-in shell. Login stays a full page, even if this layout still has the last session. */
export function AppFrame({ staff, children }: { staff?: { name: string; role: Role }; children: React.ReactNode }) {
  const path = usePathname();
  const signedIn = Boolean(staff) && path !== "/login";
  return (
    <>
      <header className="site-header nav-visible no-hero">
        <Link href="/" className="logo" aria-label="Tavaro Organizer home">
          <span className="logo-art" aria-hidden="true" />
        </Link>
        {signedIn && staff ? <OrganizerMenu role={staff.role} /> : <ThemeToggle />}
      </header>
      <main className={`section on-dark ${styles.page}`}>
        {signedIn && staff ? (
          <div className={styles.frame}>
            <aside className={`${styles.side} no-print`}><Sidebar name={staff.name} role={staff.role} /></aside>
            <div className={styles.content}><div className="container">{children}</div></div>
          </div>
        ) : <div className="container">{children}</div>}
      </main>
    </>
  );
}
