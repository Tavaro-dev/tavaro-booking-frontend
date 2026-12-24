// Global styles first: every CSS Module must load after them to override them.
import "@tavaro/ui/globals.css";
import type { Metadata } from "next";
import { Shell } from "@tavaro/ui/Shell";
import { AppFrame } from "@/components/AppFrame";
import { maybeStaff } from "@/lib/session";

export const metadata: Metadata = { title: "Tavaro Organizer", robots: { index: false, follow: false } };

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const staff = await maybeStaff();
  return (
    <Shell paper="Tavaro Organizer">
      <AppFrame staff={staff ? { name: staff.name, role: staff.role } : undefined}>{children}</AppFrame>
    </Shell>
  );
}
