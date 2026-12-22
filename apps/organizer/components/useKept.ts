"use client";

import { useEffect, useState } from "react";
import { KEY, loadDraft } from "@/lib/draft";
import * as O from "@/lib/orders";
import { indiaNow } from "@/lib/tickets";
import type { Draft } from "./EventBuilder";

type Kept = { d: Draft | null; past: O.Past; now: string };
const read = (): Kept => ({ d: loadDraft(), past: { ...O.EMPTY_PAST, ...JSON.parse(localStorage.getItem(O.PAST_KEY) ?? "{}") }, now: indiaNow() });
export const FULL = "This browser couldn't save the change. Free up some space and try again.";

/** A list this browser keeps. Undefined until it has been read. Pass functions that never change. */
export function useStored<X>(load: () => X, save: (x: X) => void) {
  const [value, setValue] = useState<X>();
  useEffect(() => {
    const read = () => setValue(load());
    read(); // the browser's storage is only known after hydration
    window.addEventListener("storage", read); // changed in another tab
    return () => window.removeEventListener("storage", read);
  }, [load]);
  return [value, (x: X) => { save(x); setValue(x); }] as const;
}

/** What this browser keeps about every event, for pages outside the event builder. Null until it has been read. */
export function useKept() {
  const [kept, setKept] = useState<Kept | null>(null);
  useEffect(() => {
    const load = () => setKept(read());
    load(); // the browser's saved event is only known after hydration
    window.addEventListener("storage", load); // changed in another tab
    return () => window.removeEventListener("storage", load);
  }, []);
  /** Changes what is saved now, not what the page loaded, so work done in another tab is kept. */
  const change = (mine: ((x: Draft) => Draft) | null, older: ((x: O.Past) => O.Past) | null): boolean => {
    let ok = true;
    try {
      const x = read();
      if (mine && x.d) localStorage.setItem(KEY, JSON.stringify(mine(x.d)));
      if (older) localStorage.setItem(O.PAST_KEY, JSON.stringify(older(x.past)));
    } catch { ok = false; }
    setKept(read());
    return ok;
  };
  return [kept, change] as const;
}
