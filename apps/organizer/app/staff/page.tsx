import { listStaff } from "@tavaro/core/organizer";
import { ActionForm, FormField } from "@tavaro/ui/ActionForm";
import { Paged } from "@/components/Pages";
import { SettingsTop } from "@/components/Settings";
import { SettingsPart } from "@tavaro/ui/Account";
import styles from "@/components/settings.module.css";
import site from "@/components/site.module.css";
import type { Power, Role } from "@tavaro/core/rules";
import { CAN, ROLES } from "@tavaro/core/roles";
import { requireStaff } from "@/lib/session";
import { addStaffAction, resetStaffPasswordAction, setPowersAction, setStaffActiveAction } from "../actions";

const ORDER: Role[] = ["organizer", "gate", "admin"];

const MAY: [Power, string][] = [["cancel", "Cancel bookings and events"], ["refund", "Send refunds"], ["export", "Download guest lists"]];

export const metadata = { title: "Team | Tavaro Organizer" };

export default async function StaffPage() {
  const me = await requireStaff("admin");
  const staff = (await listStaff()).sort((a, b) => Number(b.active) - Number(a.active));
  return (
    <>
      <SettingsTop on="team" />
      <div className={styles.page}>
        <SettingsPart title="Your team" text="Everyone here has their own sign in. Closing an account signs that person out at once, and you can open it again.">
          <Paged className={styles.passes}>{staff.map((s) => (
            <li key={s.id} className={styles.staff} data-closed={s.active ? undefined : ""}>
              <span aria-hidden="true">{s.name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase()}</span>
              <div>
                <h3>{s.name}</h3>
                <p>{ROLES[s.role as Role]}{s.id === me.id && ", you"}{!s.active && ", account closed"}</p>
                <p>{s.email}</p>
                {s.role === "organizer" && s.active && (
                  <ActionForm action={setPowersAction} id={s.id} submit="Save" plain className={styles.may}>
                    <fieldset><legend>May</legend>{MAY.map(([power, label]) => <label key={power}><input type="checkbox" name={power} defaultChecked={!s.blocked?.includes(power)} />{label}</label>)}</fieldset>
                  </ActionForm>
                )}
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
        </SettingsPart>
        <SettingsPart title="Add someone" text="Choose a role by what they need to open. Give each person their own account, so you can close one without changing the others.">
          <ActionForm action={addStaffAction} submit="Add to team" small clear className={site.form}>
            <FormField label="Name" name="name" required maxLength={100} />
            <FormField label="Email" name="email" type="email" required maxLength={100} />
            <fieldset className={styles.roles}><legend>Role</legend>{ORDER.map((r) => (
              <label key={r} className={styles.role}>
                <span><input type="radio" name="role" value={r} defaultChecked={r === "organizer"} aria-label={ROLES[r]} />{ROLES[r]}</span>
                <ul>{CAN.map((c) => <li key={c.part} data-no={c.roles.includes(r) ? undefined : ""}>{!c.roles.includes(r) && <span className={styles.sr}>Can&apos;t open: </span>}{c.part}</li>)}</ul>
              </label>
            ))}</fieldset>
          </ActionForm>
        </SettingsPart>
      </div>
    </>
  );
}
