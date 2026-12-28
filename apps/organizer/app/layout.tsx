// Global styles first: every CSS Module must load after them to override them.
import "@tavaro/ui/globals.css";
import "@tavaro/ui/staff.css";
import type { Metadata } from "next";
import { unstable_rethrow } from "next/navigation";
import { ROLES } from "@tavaro/core/roles";
import { AppFrame } from "@tavaro/ui/AppFrame";
import { Shell } from "@tavaro/ui/Shell";
import type { Group } from "@tavaro/ui/Sidebar";
import { maybeStaff } from "@/lib/session";
import { MeProvider } from "@/components/Me";
import { MoveOld } from "@/components/MoveOld";
import { signOutAction } from "./actions";

export const metadata: Metadata = { title: "Tavaro Organizer", robots: { index: false, follow: false } };

/** The main pages, grouped by job: today, the events and their people, the money, and setup. Account has its own place in each menu. */
const groups = (admin: boolean): Group[] => [
  { items: [{ href: "/dashboard", label: "Dashboard", icon: "dashboard" }] },
  { title: "Manage", items: [
    { href: "/", label: "Events", icon: "events", also: ["/events"] },
    { href: "/bookings", label: "Bookings", icon: "bookings" },
    { href: "/customers", label: "Customers", icon: "customers" },
    { href: "/organizers", label: "Organizers", icon: "organizers" },
  ] },
  { title: "Money", items: [
    { href: "/finance", label: "Finance", icon: "finance" },
    { href: "/reports", label: "Reports", icon: "reports" },
  ] },
  { items: admin ? [{ href: "/settings", label: "Settings", icon: "settings", also: ["/staff"] }] : [] },
];

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // The page says what is wrong (error.tsx). This only leaves out the menu.
  const staff = await maybeStaff().catch((e) => { unstable_rethrow(e); return undefined; });
  return (
    <Shell paper="Tavaro Organizer" theme="light">
      <AppFrame app="Organizer" staff={staff && { name: staff.name, role: ROLES[staff.role] }} groups={groups(staff?.role === "admin")} signOut={signOutAction}>{staff && <MoveOld />}<MeProvider value={{ admin: staff?.role === "admin", blocked: staff?.blocked, fee: staff?.fee }}>{children}</MeProvider></AppFrame>
    </Shell>
  );
}
