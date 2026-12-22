import { redirect } from "next/navigation";
import { ActionForm, Field } from "@tavaro/ui/ActionForm";
import styles from "@tavaro/ui/admin.module.css";
import { maybeStaff } from "@/lib/session";
import { signInAction } from "../actions";

export default async function LoginPage() {
  if (await maybeStaff()) redirect("/");
  return (
    <div className={styles.narrow}>
      <p className="eyebrow">Tavaro Organizer</p>
      <h1 className="display-2 step-title">Sign in</h1>
      <div className={styles.panel}>
        <ActionForm action={signInAction} submit="Sign In">
          <div className="form-grid">
            <Field label="Email" name="email" type="email" autoComplete="username" required full />
            <Field label="Password" name="password" type="password" autoComplete="current-password" required full />
          </div>
        </ActionForm>
      </div>
    </div>
  );
}
