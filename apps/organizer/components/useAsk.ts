"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";

/** Changes what a list shows through its web address, so the server sends only that part and a refresh or a shared link shows the same. Goes back to the first page unless told otherwise. */
export function useAsk() {
  const [router, path, query] = [useRouter(), usePathname(), useSearchParams().toString()];
  const [busy, start] = useTransition();
  const want = useRef(query);
  useEffect(() => { want.current = query; }, [query]);
  const ask = (part: Record<string, string>) => {
    const next = new URLSearchParams(want.current);
    for (const [k, v] of Object.entries({ page: "", ...part })) if (v) next.set(k, v); else next.delete(k);
    want.current = next.toString(); // a second change can come before the first one has arrived
    start(() => router.replace(`${path}?${next}`, { scroll: false }));
  };
  return { ask, busy };
}
