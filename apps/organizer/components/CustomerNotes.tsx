"use client";

import { useEffect, useState } from "react";
import styles from "@tavaro/ui/admin.module.css";

/** Notes are kept in this browser only for now: the real backend will store them. */
export function CustomerNotes({ id, initial }: { id: string; initial: string }) {
  const key = `tavaro-note-${id}`;
  const [text, setText] = useState(initial);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    const v = localStorage.getItem(key);
    if (v !== null) setText(v); // eslint-disable-line react-hooks/set-state-in-effect -- reads the browser's saved note after hydration
  }, [key]);
  return (
    <>
      <textarea className={styles.notes} aria-label="Notes" value={text} onChange={(e) => { setText(e.target.value); setSaved(false); }} placeholder="Add a note about this customer" />
      <div className={styles.submit}>
        <button type="button" className="btn solid sm" onClick={() => { localStorage.setItem(key, text); setSaved(true); }}>Save note</button>
        {saved && <span className={styles.ok} role="status">Note saved</span>}
      </div>
    </>
  );
}
