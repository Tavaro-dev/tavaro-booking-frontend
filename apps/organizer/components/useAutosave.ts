"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { openDraftAction, saveDraftAction } from "@/app/actions";
import { saver, type Saving } from "@/lib/saver";

const OFFLINE = "We couldn't reach the booking system. Please try again.";

/** Keeps an event saved while its page is open, and warns before the page closes with something unsaved. `onFirst` gets the id of a new one, and is only read once. */
export function useAutosave(onFirst: (id: string) => void) {
  const router = useRouter();
  const [{ state, why }, set] = useState<{ state: Saving; why: string }>({ state: "", why: "" });
  const [work] = useState(() => saver(saveDraftAction, (state, why) => set({ state, why }), onFirst));

  /** Writes over what the teammate saved. */
  const keepMine = async () => {
    try {
      const theirs = await openDraftAction({ id: work.id()! });
      await work.replace(theirs && { id: theirs.id, version: theirs.version, cover: theirs.draft.cover });
    } catch { set({ state: "conflict", why: OFFLINE }); }
  };

  useEffect(() => {
    const stop = (e: BeforeUnloadEvent) => { if (work.unsaved()) e.preventDefault(); };
    window.addEventListener("beforeunload", stop);
    return () => {
      window.removeEventListener("beforeunload", stop);
      if (work.unsaved()) void work.flush().then(() => router.refresh()); // the page they went to may list it
    };
  }, [work, router]);

  return { state, why, keepMine, save: work.save, flush: work.flush, opened: work.opened };
}
