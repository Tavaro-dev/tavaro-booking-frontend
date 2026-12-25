import { listStaff } from "@tavaro/core/organizer";
import { ActionForm, Field } from "@tavaro/ui/ActionForm";
import { Paged } from "@/components/Pages";
import { SettingsTop } from "@/components/Settings";
import { Part } from "@tavaro/ui/Account";
import styles from "@/components/settings.module.css";
import site from "@/components/site.module.css";
import type { Role } from "@tavaro/core/rules";
import { CAN, ROLES } from "@tavaro/core/roles";
import { requireStaff } from "@/lib/session";
import { addStaffAction, resetStaffPasswordAction, setStaffActiveAction } from "../actions";

const ORDER: Role[] = ["organizer", "gate", "admin"];

export const metadata = { title: "Team | Tavaro Organizer" };

export default async function StaffPage() {
  const me = await requireStaff("admin");
  const staff = await listStaff();
  return (
    <>
      <SettingsTop on="team" tag={false} />
      <div className={styles.page}>
        <Part title="Your team" text="Everyone here has their own sign in. Closing an account signs that person out at once, and you can open it again.">
          <Paged className={styles.passes}>{staff.map((s) => (
            <li key={s.id} className={styles.staff} data-closed={s.active ? undefined : ""}>
              <span aria-hidden="true">{s.name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase()}</span>
              <div>
                <h3>{s.name}</h3>
                <p>{ROLES[s.role as Role]}{s.id === me.id && ", you"}{!s.active && ", account closed"}</p>
                <p>{s.email}</p>
                {s.id !== me.id && s.active && (
                  <ActionForm action={resetStaffPasswordAction} id={s.id} submit="New password" plain yes="Make new password" confirm={`Give ${s.name} a new password?\nThe old one stops working and they are signed out everywhere. You'll see the new one here to pass on.`} />
                )}
                {s.id !== me.id && (
                  <ActionForm action={setStaffActiveAction} id={s.id} submit={s.active ? "Close account" : "Reopen"} plain confirm={s.active ? `Close ${s.name}'s account?\nThey will be signed out at once.` : undefined}>
                    <input type="hidden" name="active" value={s.active ? "no" : "yes"} />
                  </ActionForm>
                )}
              </div>
            </li>
          ))}</Paged>
        </Part>
        <Part title="Add someone" text="Choose a role by what they need to open. Give each person their own account, so you can close one without changing the others.">
          <ActionForm action={addStaffAction} submit="Add to team" small clear className={site.form}>
            <Field label="Name" name="name" required maxLength={100} />
            <Field label="Email" name="email" type="email" required maxLength={100} />
            <fieldset className={styles.roles}><legend>Role</legend>{ORDER.map((r) => (
              <label key={r} className={styles.role}>
                <span><input type="radio" name="role" value={r} defaultChecked={r === "organizer"} aria-label={ROLES[r]} />{ROLES[r]}</span>
                <ul>{CAN.map((c) => <li key={c.part} data-no={c.roles.includes(r) ? undefined : ""}>{!c.roles.includes(r) && <span className={styles.sr}>Can&apos;t open: </span>}{c.part}</li>)}</ul>
              </label>
            ))}</fieldset>
          </ActionForm>
        </Part>
      </div>
    </>
  );
}
