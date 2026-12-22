import { redirect } from "next/navigation";
import { LOGIN_URL, maybeStaff } from "@/lib/session";

/** There is one sign in page for all staff, on the organizer. */
export default async function LoginPage() {
  redirect((await maybeStaff()) ? "/" : LOGIN_URL);
}
