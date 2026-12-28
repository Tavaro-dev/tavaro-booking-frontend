"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PhoneMenu } from "./PhoneMenu";
import { Sidebar, type Menu } from "./Sidebar";
import { ThemeToggle } from "./ThemeToggle";
import styles from "./admin.module.css";

/** The signed-in shell: the sidebar, or the full-screen menu where it doesn't fit. Login stays a full page, even if this layout still has the last session. */
export function AppFrame({ staff, children, ...menu }: Omit<Menu, "staff"> & { staff?: Menu["staff"]; children: React.ReactNode }) {
  const path = usePathname();
  const signedIn = staff && path !== "/login";
  return (
    <>
      <header className="site-header nav-visible no-hero">
        <Link href="/" className="logo" aria-label={`Tavaro ${menu.app} home`}>
          <span className="logo-art" aria-hidden="true" />
        </Link>
        {signedIn ? <PhoneMenu links={menu.groups.flatMap((g) => g.items)} signOut={menu.signOut} /> : <ThemeToggle />}
      </header>
      <main className={`section on-dark ${styles.page}`}>
        {signedIn ? (
          <div className={styles.frame}>
            <aside className={`${styles.side} no-print`}><Sidebar staff={staff} {...menu} /></aside>
            <div className={styles.content}><div className="container">{children}</div></div>
          </div>
        ) : <div className="container">{children}</div>}
      </main>
    </>
  );
}
