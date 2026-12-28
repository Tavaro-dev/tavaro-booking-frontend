"use client";

import { useEffect, useRef } from "react";

/** A search box that asks once the typing stops. */
export function Search({ q, onAsk, ...input }: { q: string; onAsk: (q: string) => void; placeholder: string; "aria-label": string }) {
  const box = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => { if (box.current && box.current !== document.activeElement) box.current.value = q; }, [q]); // cleared by a button, or an older address
  useEffect(() => () => clearTimeout(timer.current), []);
  return <input ref={box} type="search" maxLength={100} defaultValue={q} onChange={(e) => { const v = e.target.value.trim(); clearTimeout(timer.current); timer.current = setTimeout(() => onAsk(v), 300); }} {...input} />;
}
