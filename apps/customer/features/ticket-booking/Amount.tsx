"use client";

import { useState } from "react";
import styles from "./ticket-booking.module.css";

/** An amount in rupees that the guest chooses. Kept in paise, and never below `min`. */
export function Amount({ label, min, value, onChange }: { label: string; min: number; value: number; onChange: (paise: number) => void }) {
  const [typed, setTyped] = useState(String(value / 100));
  const settle = () => { const n = Math.max(min, Math.round(Number(typed) * 100) || 0); setTyped(String(n / 100)); onChange(n); };
  return <label className={`field ${styles.amount}`}><span>{label}</span><input type="number" inputMode="decimal" min={min / 100} step="any" value={typed} onChange={(e) => { setTyped(e.target.value); const n = Math.round(Number(e.target.value) * 100); if (n >= min) onChange(n); }} onBlur={settle} /></label>;
}
