// Global styles first: every CSS Module must load after them to override them.
import "@tavaro/ui/globals.css";
import type { Metadata } from "next";
import { ROLES } from "@tavaro/core/roles";
import { AppFrame } from "@tavaro/ui/AppFrame";
import { Shell } from "@tavaro/ui/Shell";
import type { Item } from "@tavaro/ui/Sidebar";
import { maybeStaff } from "@/lib/session";
import { signOutAction } from "./actions";

export const metadata: Metadata = { title: "Tavaro Gate", robots: { index: false, follow: false } };

const MENU: Item[][] = [[{ href: "/", label: "Dates", icon: "events", also: ["/scan"] }]];

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const staff = await maybeStaff();
  return (
    <Shell paper="Tavaro Gate">
      <AppFrame app="Gate" staff={staff && { name: staff.name, role: ROLES[staff.role] }} groups={MENU} signOut={signOutAction}>{children}</AppFrame>
    </Shell>
  );
}
