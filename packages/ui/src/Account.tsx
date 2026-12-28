"use client";

import { useState } from "react";
import { ActionForm, type Result } from "./ActionForm";
import { useTheme } from "./Theme";
import { shareTheme } from "./ThemeToggle";
import styles from "./account.module.css";
import { useReady } from "./ready";

type ChangePassword = (state: Result, form: FormData) => Promise<Result>;

function PasswordForm({ min, action }: { min: number; action: ChangePassword }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [show, setShow] = useState(false);
  const type = show ? "text" : "password";
  const rules: [string, boolean][] = [
    [`At least ${min} characters, not just spaces`, next.length >= min && next.replace(/\s/g, "").length >= 8],
    ["Different from your current one", !!next && !!current && next !== current],
    ["Typed the same twice", !!next && next === again],
  ];
  const ready = !!current && rules.every(([, ok]) => ok);
  const field = (label: string, name: string, value: string, set: (v: string) => void, auto: string) => (
    <label className={styles.field} data-field={name}>{label}<input name={name} type={type} value={value} onChange={(e) => set(e.target.value)} autoComplete={auto} autoCapitalize="none" spellCheck={false} required aria-describedby={name === "current" ? undefined : "password-rules"} /></label>
  );
  return (
    <ActionForm action={action} submit="Change password" small disabled={!ready} className={styles.form}>
      {field("Current password", "current", current, setCurrent, "current-password")}
      {field("New password", "next", next, setNext, "new-password")}
      {field("New password again", "again", again, setAgain, "new-password")}
      <ul id="password-rules" className={styles.rules}>{rules.map(([text, ok]) => <li key={text} data-ok={ok ? "" : undefined}>{text}<span className={styles.sr}>{ok ? ", done" : ", not yet"}</span></li>)}</ul>
      <label className={styles.check}><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />Show passwords</label>
    </ActionForm>
  );
}

const LOOKS = [["light", "Light", ""], ["dark", "Dark", ""], ["system", "Same as this device", "Switches when your device does"]] as const;
/** A small drawing of the app: the menu, a maroon pass and two lines. */
const Screen = ({ dark }: { dark?: boolean }) => <span className={styles.screen} data-dark={dark ? "" : undefined}><i /><i /><i /></span>;

function Appearance() {
  const ready = useReady(); // the saved choice is only known in the browser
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

export const SettingsPart = ({ title, text, children }: { title: React.ReactNode; text: React.ReactNode; children: React.ReactNode }) => (
  <section className={styles.part}><header><h2>{title}</h2><p>{text}</p></header><div>{children}</div></section>
);

/** "Your account", the same in the organizer and the scanner: a staff pass, then the password, the look and signing out. */
export function Account({ name, email, pass, can, min, changePassword, signOut }: { name: string; email: string; pass: string; can: { part: string; ok: boolean }[]; min: number; changePassword: ChangePassword; signOut: () => Promise<void> }) {
  return (
    <div className={styles.page}>
      <h1 className="display-3">Your account</h1>
      <section className={styles.pass} aria-label="Your details">
        <div className={styles.holder}>
          <span className={`logo-art ${styles.logo}`} aria-hidden="true" />
          <div>
            <h2>{name}</h2>
            <p>{email}</p>
          </div>
        </div>
        <div className={styles.stub}>
          <h3>{pass} pass</h3>
          <ul>{can.map((c) => c.ok ? <li key={c.part}>{c.part}</li> : <li key={c.part} data-no=""><span className={styles.sr}>Can&apos;t open: </span>{c.part}</li>)}</ul>
        </div>
      </section>

      <SettingsPart title="Password" text="Changing it signs you out on every device. You then sign in again with the new one."><PasswordForm min={min} action={changePassword} /></SettingsPart>
      <SettingsPart title="Appearance" text="Only changes how Tavaro looks in this browser."><Appearance /></SettingsPart>
      <SettingsPart title="Sign out" text="Do this when you finish on a shared computer.">
        <form action={signOut}><button type="submit" className="btn outline sm">Sign out of this device</button></form>
      </SettingsPart>
    </div>
  );
}
