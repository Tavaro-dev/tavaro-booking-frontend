"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { moveOldAction } from "@/app/actions";

const DONE = "tavaro-moved";

/** Settings and one unfinished event used to be kept only in this browser. This sends them to the team's own place once. What was here stays, so nothing is lost if it goes wrong.
 *  ponytail: delete this, moveOldAction and lib/old.ts once everyone has signed in since 2027 began. */
export function MoveOld() {
  const router = useRouter();
  useEffect(() => {
    try {
      const [settings, draft] = [localStorage.getItem("tavaro-settings"), localStorage.getItem("tavaro-event-draft")];
      if (localStorage.getItem(DONE) || (!settings && !draft)) return;
      moveOldAction(settings ?? "", draft ?? "").then((r) => { if (!r.error) { localStorage.setItem(DONE, "1"); router.refresh(); } }, () => { /* tried again on the next visit */ });
    } catch { /* this browser keeps nothing */ }
  }, [router]);
  return null;
}
