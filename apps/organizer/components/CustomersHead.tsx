import Link from "next/link";
import type { ReactNode } from "react";
import admin from "@tavaro/ui/admin.module.css";
import one from "./bookings.module.css";
import styles from "./customers.module.css";

/** The top of the customers pages: the list, or what all of them together show. */
export const CustomersHead = ({ insights, children }: { insights?: boolean; children?: ReactNode }) => (
  <div className={admin.head}>
    <h1 className="display-3">Customers</h1>
    <nav className={`${one.view} ${styles.which}`} aria-label="Customers">
      <Link href="/customers" aria-current={insights ? undefined : "page"}>List</Link>
      <Link href="/customers/insights" aria-current={insights ? "page" : undefined}>Insights</Link>
    </nav>
    {children}
  </div>
);
