import { listStaff } from "@tavaro/core/organizer";
import { ActionForm, Field } from "@tavaro/ui/ActionForm";
import styles from "@tavaro/ui/admin.module.css";
import { requireStaff } from "@/lib/session";
import { addStaffAction, setStaffActiveAction } from "../actions";

const ROLES = { organizer: "Organizer: events, sales and bookings", gate: "Gate: the entry scanner only", admin: "Admin: everything, and staff" };

export default async function StaffPage() {
  const me = await requireStaff("admin");
  const staff = await listStaff();
  return (
    <>
      <h1 className="display-3">Staff</h1>
      <div className={styles.panel}>
        <div className={styles.scroll}>
          <table className={styles.table}>
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th aria-label="Actions" /></tr></thead>
            <tbody>
              {staff.map((s) => (
                <tr key={s.id}>
                  <td>{s.name}</td>
                  <td>{s.email}</td>
                  <td>{s.role}{!s.active && " · closed"}</td>
                  <td>
                    {s.id !== me.id && (
                      <ActionForm action={setStaffActiveAction} id={s.id} submit={s.active ? "Close account" : "Reopen"} plain confirm={s.active ? `Close ${s.name}'s account? They will be signed out at once.` : undefined}>
                        <input type="hidden" name="active" value={s.active ? "no" : "yes"} />
                      </ActionForm>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className={styles.panel}>
        <h2 className="display-3">Add someone</h2>
        <ActionForm action={addStaffAction} submit="Add" clear>
          <div className="form-grid">
            <Field label="Name" name="name" required maxLength={100} />
            <Field label="Email" name="email" type="email" required maxLength={100} />
            <label className="field full">
              <span className={styles.label}>Role</span>
              <select name="role" defaultValue="organizer">
                {Object.entries(ROLES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
          </div>
        </ActionForm>
      </div>
    </>
  );
}
