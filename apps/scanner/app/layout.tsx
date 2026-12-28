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
import { signOutAction } from "./actions";

export const metadata: Metadata = { title: "Tavaro Gate", robots: { index: false, follow: false } };

const MENU: Group[] = [{ items: [{ href: "/", label: "Dates", icon: "events", also: ["/scan"] }] }];

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // The page says what is wrong (error.tsx). This only leaves out the menu.
  const staff = await maybeStaff().catch((e) => { unstable_rethrow(e); return undefined; });
  return (
    <Shell paper="Tavaro Gate">
      <AppFrame app="Gate" staff={staff && { name: staff.name, role: ROLES[staff.role] }} groups={MENU} signOut={signOutAction}>{children}</AppFrame>
    </Shell>
  );
}
