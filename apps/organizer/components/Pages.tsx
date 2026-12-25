"use client";

import { Children, useRef, useState, type ReactNode } from "react";
import { CHOICES, MAX, MIN, USUAL, pageOf, rowsOf } from "@/lib/rows";
import { useStored } from "./useKept";
import styles from "./pages.module.css";

const KEY = "tavaro-rows";
const load = () => rowsOf(localStorage.getItem(KEY));
const save = (n: number) => { try { localStorage.setItem(KEY, String(n)); } catch { /* full: the choice still holds until the page is left */ } };

/** Splits a long list into pages. The number of rows is one choice for every list, kept in this browser. `data-rows` marks where turning a page scrolls to, when that is not the list itself. */
export function usePages() {
  const [per = USUAL, setPer] = useStored(load, save);
  const [at, setAt] = useState(0);
  const cut = (total: number, always = false) => {
    const p = pageOf(total, per, at);
    return { ...p, pager: (always ? total > 0 : total > MIN) && <Pager {...p} total={total} per={per} go={setAt} setPer={(n) => { setPer(n); setAt(Math.floor(p.from / n)); }} /> };
  };
  return { cut, first: () => setAt(0) };
}

/** A plain list in pages, for lists with nothing to filter. */
export function Paged({ className, children }: { className?: string; children: ReactNode }) {
  const items = Children.toArray(children);
  const { from, to, pager } = usePages().cut(items.length);
  return <><ul className={className}>{items.slice(from, to)}</ul>{pager}</>;
}

function Pager({ page, pages, from, to, total, per, go, setPer }: ReturnType<typeof pageOf> & { total: number; per: number; go: (n: number) => void; setPer: (n: number) => void }) {
  const [own, setOwn] = useState(false);
  const custom = own || !CHOICES.includes(per);
  const typed = (el: HTMLInputElement) => { const n = rowsOf(el.value); el.value = String(n); if (n !== per) setPer(n); };
  const box = useRef<HTMLDivElement>(null);
  const turn = (n: number) => { go(n); (box.current?.closest("[data-rows]") ?? document.querySelector("[data-rows]") ?? box.current?.previousElementSibling)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); };
  return (
    <div ref={box} className={`${styles.pager} no-print`}>
      <div className={styles.per}>
        <label>Rows per page
          <select value={custom ? "own" : per} onChange={(e) => { setOwn(e.target.value === "own"); if (e.target.value !== "own") setPer(Number(e.target.value)); }}>
            {CHOICES.map((n) => <option key={n}>{n}</option>)}<option value="own">Custom</option>
          </select>
        </label>
        {custom && <input key={per} type="number" inputMode="numeric" min={MIN} max={MAX} defaultValue={per} aria-label={`Your own number of rows, ${MIN} to ${MAX}`} onBlur={(e) => typed(e.target)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); typed(e.currentTarget); } }} />}
      </div>
      <p role="status">{from + 1} to {to} of {total.toLocaleString("en-IN")}</p>
      {pages > 1 && <nav aria-label="Pages">
        <button type="button" aria-label="Previous page" disabled={page === 0} onClick={() => turn(page - 1)}>←</button>
        <span>Page {page + 1} of {pages}</span>
        <button type="button" aria-label="Next page" disabled={page === pages - 1} onClick={() => turn(page + 1)}>→</button>
      </nav>}
    </div>
  );
}
