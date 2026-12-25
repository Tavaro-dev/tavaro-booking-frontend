// Global styles first: every CSS Module must load after them to override them.
import "@tavaro/ui/globals.css";
import type { Metadata } from "next";
import { ROLES } from "@tavaro/core/roles";
import { AppFrame } from "@tavaro/ui/AppFrame";
import { Shell } from "@tavaro/ui/Shell";
import type { Item } from "@tavaro/ui/Sidebar";
import { maybeStaff } from "@/lib/session";
import { signOutAction } from "./actions";

export const metadata: Metadata = { title: "Tavaro Organizer", robots: { index: false, follow: false } };

/** The main pages, grouped by job: today, the events and their people, the money, and setup. Account has its own place in each menu. */
const groups = (admin: boolean): Item[][] => [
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

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const staff = await maybeStaff();
  return (
    <Shell paper="Tavaro Organizer">
      <AppFrame app="Organizer" staff={staff && { name: staff.name, role: ROLES[staff.role] }} groups={groups(staff?.role === "admin")} signOut={signOutAction}>{children}</AppFrame>
    </Shell>
  );
}
