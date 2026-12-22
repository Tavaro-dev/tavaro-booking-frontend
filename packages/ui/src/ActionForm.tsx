"use client";

import { startTransition, useActionState, useRef } from "react";
import styles from "./admin.module.css";
import { sure } from "./sure";

export type Result = { ok?: string; error?: string };

/** A form for a server action: shows what happened, and keeps what was typed when it is refused. */
export function ActionForm({
  action,
  id,
  submit,
  children,
  confirm,
  yes = submit,
  danger,
  className,
  small,
  plain,
  clear,
  disabled,
}: {
  action: (state: Result, form: FormData) => Promise<Result>;
  id?: string;
  submit: string;
  children?: React.ReactNode;
  confirm?: string; // asked first: the question, then a line break and what it means
  yes?: string; // the button that agrees, when `submit` is too short to stand alone
  danger?: boolean; // agreeing can't be undone
  className?: string;
  small?: boolean;
  plain?: boolean;
  clear?: boolean; // empty the fields after success
  disabled?: boolean; // not ready to send yet
}) {
  const ref = useRef<HTMLFormElement>(null);
  const [state, dispatch, busy] = useActionState(async (previous: Result, form: FormData) => {
    let result: Result;
    try {
      result = await action(previous, form);
    } catch (e) {
      if (e instanceof Error && "digest" in e) throw e; // a redirect
      return { error: "We couldn't reach the server. Please try again." };
    }
    if (clear && result?.ok) ref.current?.reset();
    return result ?? {};
  }, {});
  return (
    <form
      ref={ref}
      className={className}
      onSubmit={async (e) => {
        e.preventDefault(); // `action=` would empty the fields even when the change is refused
        const form = new FormData(e.currentTarget);
        if (confirm && !(await sure(confirm, yes, danger))) return;
        startTransition(() => dispatch(form));
      }}
    >
      {id !== undefined && <input type="hidden" name="id" value={id} />}
      {children}
      <div className={styles.submit}>
        <button type="submit" className={plain ? styles.link : `btn solid${small ? " sm" : ""}`} disabled={busy || disabled}>
          {busy ? "Working..." : submit}
        </button>
        {state.error && <p role="alert" className={styles.error}>{state.error}</p>}
        {state.ok && <p role="status" className={styles.ok}>{state.ok}</p>}
      </div>
    </form>
  );
}

export function Field({ label, name, full, area, hint, ...input }: { label: string; name: string; full?: boolean; area?: boolean; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={`field${full ? " full" : ""}`}>
      <span className={styles.label}>{label}</span>
      {area ? <textarea name={name} defaultValue={input.defaultValue} required={input.required} maxLength={input.maxLength} rows={7} /> : <input name={name} {...input} />}
      {hint && <span className={styles.hint}>{hint}</span>}
    </label>
  );
}
