"use client";

import { PhoneMenu } from "@tavaro/ui/PhoneMenu";
import { signOutAction } from "@/app/actions";
import { groups } from "./Sidebar";

/** The sidebar's links, for screens too narrow for it. Account has its own button in the menu. */
export function OrganizerMenu({ role }: { role: string }) {
  return <PhoneMenu links={groups(role === "admin").flat()} signOut={signOutAction} />;
}
