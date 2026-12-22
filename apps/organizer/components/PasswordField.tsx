"use client";

import { useState } from "react";
import styles from "./login.module.css";

export function PasswordField() {
  const [show, setShow] = useState(false);
  return (
    <div className={styles.password}>
      <label className="field"><span>Password</span><input name="password" type={show ? "text" : "password"} autoComplete="current-password" autoCapitalize="none" spellCheck={false} required /></label>
      <button type="button" aria-label="Show password" aria-pressed={show} onClick={() => setShow(!show)}>{show ? "Hide" : "Show"}</button>
    </div>
  );
}
