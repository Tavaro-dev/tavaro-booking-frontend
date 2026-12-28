"use client";

import { useState } from "react";
import { MAX_AMOUNT } from "@tavaro/core/rules";
import { formatInr } from "@tavaro/ui/format";
import styles from "./ticket-booking.module.css";

/** An amount in rupees that the guest chooses. Kept in paise, from `min` to what one payment can take. It says so when it changes what was typed. */
export function Amount({ label, min, value, onChange }: { label: string; min: number; value: number; onChange: (paise: number) => void }) {
  const [typed, setTyped] = useState(String(value / 100));
  const [said, setSaid] = useState("");
  const settle = () => { const want = Math.round(Number(typed) * 100) || 0; const n = Math.min(MAX_AMOUNT, Math.max(min, want)); setSaid(want < min ? `The least is ${formatInr(min)}, so we changed it.` : want > n ? `The most is ${formatInr(n)}, so we changed it.` : ""); setTyped(String(n / 100)); onChange(n); };
  return <label className={`field ${styles.amount}`}><span>{label}</span><input type="number" inputMode="decimal" min={min / 100} max={MAX_AMOUNT / 100} step="any" value={typed} onChange={(e) => { setTyped(e.target.value); const n = Math.round(Number(e.target.value) * 100); if (n >= min && n <= MAX_AMOUNT) onChange(n); }} onBlur={settle} />{said && <small role="status">{said}</small>}</label>;
}
