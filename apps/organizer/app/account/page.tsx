import { MIN_PASSWORD } from "@tavaro/core/auth";
import { CAN, ROLES } from "@tavaro/core/roles";
import { Account } from "@tavaro/ui/Account";
import { requireStaff } from "@/lib/session";
import { changePasswordAction, signOutAction } from "../actions";

export const metadata = { title: "Your account | Tavaro Organizer" };

export default async function AccountPage() {
  const me = await requireStaff();
  return <Account name={me.name} email={me.email} pass={ROLES[me.role]} can={CAN.map((c) => ({ part: c.part, ok: c.roles.includes(me.role) }))} min={MIN_PASSWORD} changePassword={changePasswordAction} signOut={signOutAction} />;
}
