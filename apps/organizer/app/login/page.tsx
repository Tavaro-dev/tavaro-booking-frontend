import { redirect } from "next/navigation";
import { ActionForm, Field } from "@tavaro/ui/ActionForm";
import { PasswordField } from "@/components/PasswordField";
import styles from "@/components/login.module.css";
import site from "@/components/site.module.css";
import { current, SCANNER_URL } from "@/lib/session";
import { signInAction, signOutAction } from "../actions";

export const metadata = { title: "Sign in | Tavaro" };

/** The engraving on the ticket: one closed wave per ring, turned a little for each copy, which weaves the pattern. */
const RINGS = [
  { id: "outer", radius: 262, depth: 32, waves: 12, copies: 10 },
  { id: "inner", radius: 206, depth: 20, waves: 18, copies: 6 },
];
const wave = ({ radius, depth, waves }: (typeof RINGS)[number]) => `M${Array.from({ length: 360 }, (_, i) => {
  const a = (i * Math.PI) / 180, r = radius + depth * Math.cos(waves * a);
  return `${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`;
}).join("L")}Z`;
const Engraving = () => (
  <svg className={styles.engraving} viewBox="-300 -300 600 600" aria-hidden="true">
    <defs>{RINGS.map((x) => <path key={x.id} id={`ring-${x.id}`} d={wave(x)} />)}</defs>
    {RINGS.map((x) => <g key={x.id}>{Array.from({ length: x.copies }, (_, i) => <use key={i} href={`#ring-${x.id}`} transform={`rotate(${(i * 360) / x.waves / x.copies})`} />)}</g>)}
    <circle r="298" /><circle r="180" />
  </svg>
);

/** The one sign in page for all staff. The scanner sends people here too. */
export default async function LoginPage() {
  const staff = await current();
  if (staff && staff.role !== "gate") redirect("/dashboard");
  return (
    <div className={styles.login}>
      <div className={styles.ticket}>
        <div className={styles.pass}>
          <Engraving />
          <span className={`logo-art ${styles.logo}`} role="img" aria-label="Tavaro" />
        </div>
        <div className={styles.side}>
          {staff ? <>
            {/* A link, not a redirect: a scanner that can't see they are signed in sends them back here, and the two would never stop. */}
            <h1>You&apos;re signed in</h1>
            <p>{staff.name}, the scanner is ready for you.</p>
            <form action={signOutAction} className={`${site.form} ${styles.form}`}>
              <a href={SCANNER_URL} className="btn solid">Open the scanner</a>
              <button type="submit" className="btn outline">Sign out</button>
            </form>
          </> : <>
            <h1>Sign in</h1>
            <p>One sign in for the whole team. We&apos;ll open the right page for you.</p>
            <ActionForm action={signInAction} submit="Sign in" className={`${site.form} ${styles.form}`}>
              <Field label="Email" name="email" type="email" autoComplete="username" required />
              <PasswordField />
            </ActionForm>
            <p className={styles.help}>No account? Ask a Tavaro admin.</p>
          </>}
        </div>
      </div>
    </div>
  );
}
