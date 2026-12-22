import { MIN_PASSWORD } from "@tavaro/core/auth";
import { Appearance, PasswordForm } from "@/components/Account";
import styles from "@/components/account.module.css";
import { Part } from "@/components/Settings";
import { CAN, ROLES } from "@/lib/roles";
import { requireStaff } from "@/lib/session";
import { signOutAction } from "../actions";

export const metadata = { title: "Your account | Tavaro Organizer" };

export default async function AccountPage() {
  const me = await requireStaff();
  return (
    <div className={styles.page}>
      <h1 className="display-3">Your account</h1>
      <section className={styles.pass} aria-label="Your details">
        <div className={styles.holder}>
          <span className={`logo-art ${styles.logo}`} aria-hidden="true" />
          <div>
            <h2>{me.name}</h2>
            <p>{me.email}</p>
          </div>
        </div>
        <div className={styles.stub}>
          <h3>{ROLES[me.role]} pass</h3>
          <ul>{CAN.map((c) => c.roles.includes(me.role) ? <li key={c.part}>{c.part}</li> : <li key={c.part} data-no=""><span className={styles.sr}>Can&apos;t open: </span>{c.part}</li>)}</ul>
        </div>
      </section>

      <Part title="Password" text="Changing it signs you out on every device. You then sign in again with the new one."><PasswordForm min={MIN_PASSWORD} /></Part>
      <Part title="Appearance" text="Only changes how Tavaro looks in this browser."><Appearance /></Part>
      <Part title="Sign out" text="Do this when you finish on a shared computer.">
        <form action={signOutAction}><button type="submit" className="btn outline sm">Sign out of this device</button></form>
      </Part>
    </div>
  );
}
