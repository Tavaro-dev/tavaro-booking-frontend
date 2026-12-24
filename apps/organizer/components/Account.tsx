"use client";

import { useState, useSyncExternalStore } from "react";
import { useTheme } from "@tavaro/ui/Theme";
import { ActionForm } from "@tavaro/ui/ActionForm";
import { shareTheme } from "@tavaro/ui/ThemeToggle";
import { changePasswordAction } from "@/app/actions";
import { Check } from "./TicketsStep";
import b from "./builder.module.css";
import styles from "./account.module.css";

export function PasswordForm({ min }: { min: number }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [show, setShow] = useState(false);
  const type = show ? "text" : "password";
  const rules: [string, boolean][] = [
    [`At least ${min} characters`, next.length >= min],
    ["Different from your current one", !!next && !!current && next !== current],
    ["Typed the same twice", !!next && next === again],
  ];
  const ready = !!current && rules.every(([, ok]) => ok);
  const field = (label: string, name: string, value: string, set: (v: string) => void, auto: string) => (
    <label className={b.field} data-field={name}>{label}<input name={name} type={type} value={value} onChange={(e) => set(e.target.value)} autoComplete={auto} autoCapitalize="none" spellCheck={false} required aria-describedby={name === "current" ? undefined : "password-rules"} /></label>
  );
  return (
    <ActionForm action={changePasswordAction} submit="Change password" small disabled={!ready} className={styles.form}>
      {field("Current password", "current", current, setCurrent, "current-password")}
      {field("New password", "next", next, setNext, "new-password")}
      {field("New password again", "again", again, setAgain, "new-password")}
      <ul id="password-rules" className={styles.rules}>{rules.map(([text, ok]) => <li key={text} data-ok={ok ? "" : undefined}>{text}<span className={styles.sr}>{ok ? ", done" : ", not yet"}</span></li>)}</ul>
      <Check label="Show passwords" on={show} set={setShow} />
    </ActionForm>
  );
}

const LOOKS = [["light", "Light", ""], ["dark", "Dark", ""], ["system", "Same as this device", "Switches when your device does"]] as const;
/** A small drawing of the app: the menu, a maroon pass and two lines. */
const Screen = ({ dark }: { dark?: boolean }) => <span className={styles.screen} data-dark={dark ? "" : undefined}><i /><i /><i /></span>;

const never = () => () => {};
export function Appearance() {
  const ready = useSyncExternalStore(never, () => true, () => false); // the saved choice is only known in the browser
  const { theme, setTheme } = useTheme();
  if (!ready) return <div className={styles.wait} />;
  return (
    <fieldset className={styles.looks}><legend className={styles.sr}>Theme</legend>
      {LOOKS.map(([v, name, hint]) => (
        <label key={v} className={styles.look}>
          <span className={styles.screens} aria-hidden="true">{v !== "dark" && <Screen />}{v !== "light" && <Screen dark />}</span>
          <span className={styles.name}><input type="radio" name="theme" checked={(theme ?? "system") === v} onChange={() => { setTheme(v); shareTheme(v); }} /><span>{name}{hint && <small>{hint}</small>}</span></span>
        </label>
      ))}
    </fieldset>
  );
}
