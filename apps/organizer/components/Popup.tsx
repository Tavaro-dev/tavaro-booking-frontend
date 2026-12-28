"use client";

import { createContext, use, useEffect, useRef, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { sure } from "@tavaro/ui/sure";
import { Icon } from "./fields";
import popup from "./popup.module.css";

const Leaving = createContext<() => void>(() => {});

/** Whether anything typed differs from what was there when the form opened. */
export const changed = (before: unknown, now: unknown) => JSON.stringify(before) !== JSON.stringify(now);

/** A pop-up that opens itself. With `typed`, closing it any way but saving asks first, so nothing written is lost by mistake. */
export function Popup({ typed = false, children, ...dialog }: { typed?: boolean; onClose: () => void } & ComponentProps<"dialog">) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  const leave = async () => { if (!typed || (await sure("Close without saving?\nWhat you typed here will be lost.", "Close without saving", true))) ref.current?.close(); };
  return (
    <dialog
      {...dialog}
      ref={ref}
      // Browsers let a second Esc through whatever a page says, so the key itself is stopped. `onCancel` is for a phone's Back gesture.
      onKeyDown={(e) => { if (typed && e.key === "Escape") { e.preventDefault(); void leave(); } }}
      onCancel={(e) => { if (typed && e.target === e.currentTarget) { e.preventDefault(); void leave(); } }}
    >
      <Leaving value={leave}>{children}</Leaving>
    </dialog>
  );
}

/** Closes the pop-up it is in. */
export const CloseIcon = () => <button type="button" className={popup.close} aria-label="Close" onClick={use(Leaving)}><Icon of="close" /></button>;
const Cancel = () => <button type="button" className="btn outline sm" onClick={use(Leaving)}>Cancel</button>;

/** The panel at the side, for changing one thing. `error` shows above the buttons, and `other` replaces Cancel. */
export function SidePanel({ title, typed, error, save = "Save", busy, other, onSubmit, onClose, children }: { title: string; typed: boolean; error: string; save?: string; busy?: boolean; other?: ReactNode; onSubmit: (form: HTMLFormElement) => void; onClose: () => void; children: ReactNode }) {
  return (
    <Popup className={popup.side} typed={typed} onClose={onClose} aria-labelledby="side-title">
      <form noValidate onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); onSubmit(e.currentTarget); }}>
        <header><h2 id="side-title">{title}</h2><CloseIcon /></header>
        <div className={popup.body}>{children}</div>
        <footer>
          <p id="side-wrong" role="alert">{error}</p>
          {other ?? <Cancel />}
          <button type="submit" className="btn solid sm" disabled={busy}>{busy ? "Saving…" : save}</button>
        </footer>
      </form>
    </Popup>
  );
}

/** The pop-up in the middle. `wide`: laid out by its own form, as a ticket with the stub on the right. */
export function Box({ title, typed, mark, cheer, wide, onClose, children }: { title: string; typed?: boolean; mark?: boolean; cheer?: boolean; wide?: boolean; onClose: () => void; children: ReactNode }) {
  return (
    <Popup className={popup.box} typed={typed} data-cheer={cheer ? "" : undefined} data-wide={wide ? "" : undefined} onClose={onClose} aria-labelledby="box-title">
      <CloseIcon />
      {cheer && <span className={popup.sparks} aria-hidden="true">{[0, 1, 2, 3, 4, 5, 6, 7].map((n) => <i key={n} />)}</span>}
      {mark && <span className={popup.mark}><Icon of="free" /></span>}
      <h2 id="box-title">{title}</h2>
      {children}
    </Popup>
  );
}
