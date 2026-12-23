"use client";

import { useState } from "react";
import { GUESTS_READY } from "@tavaro/core/rules";
import { Guests } from "./Guests";
import { Scanner } from "./Scanner";
import styles from "./gate.module.css";

const TABS = [["scan", "Scan"], ["guests", "Guests"]] as const;

/** The two ways in. Switching needs no server, so it works with no signal; Scan stays put, so its result is there on return. */
export function Gate({ slotId }: { slotId: string }) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("scan");
  if (!GUESTS_READY) return <Scanner slotId={slotId} active />;
  return (
    <>
      <nav className={styles.tabs} aria-label="Ways to let guests in">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" aria-current={tab === id ? "page" : undefined} onClick={() => { setTab(id); window.scrollTo(0, 0); }}>{label}</button>
        ))}
      </nav>
      <div hidden={tab !== "scan"}><Scanner slotId={slotId} active={tab === "scan"} /></div>
      {tab === "guests" && <Guests slotId={slotId} />}
    </>
  );
}
