import { MIN_PASSWORD } from "@tavaro/core/auth";
import { ActionForm, Field } from "@tavaro/ui/ActionForm";
import styles from "@tavaro/ui/admin.module.css";
import { requireStaff } from "@/lib/session";
import { changePasswordAction } from "../actions";

export default async function AccountPage() {
  const me = await requireStaff();
  const next = { type: "password", autoComplete: "new-password", required: true, minLength: MIN_PASSWORD, full: true };
  return (
    <div className={styles.narrow}>
      <h1 className="display-3">Your account</h1>
      <p className={styles.muted}>{me.name} · {me.email} · {me.role}</p>
      <div className={styles.panel}>
        <ActionForm action={changePasswordAction} submit="Change Password">
          <div className="form-grid">
            <Field label="Current password" name="current" type="password" autoComplete="current-password" required full />
            <Field label="New password" name="next" hint={`At least ${MIN_PASSWORD} characters. You'll sign in again after changing it.`} {...next} />
            <Field label="New password again" name="again" {...next} />
          </div>
        </ActionForm>
      </div>
    </div>
  );
}
