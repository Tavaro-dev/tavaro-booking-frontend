import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import type { Staff } from "@tavaro/core/auth";
import { BusyError, OrderError } from "@tavaro/core/orders";
import type { Role } from "@tavaro/core/rules";
import type { Result } from "@tavaro/ui/ActionForm";
import { requireStaff } from "./session";

/** Every action goes through here: checks who is asking, then makes the change and refreshes the pages. */
export async function run(work: (staff: Staff) => Promise<string>, role?: Exclude<Role, "gate">): Promise<Result> {
  try {
    const ok = await work(await requireStaff(role));
    revalidatePath("/", "layout");
    return { ok };
  } catch (e) {
    unstable_rethrow(e); // redirects
    if (e instanceof OrderError || e instanceof BusyError) return { error: e.message };
    console.error(e);
    return { error: "Something went wrong on our side. Please try again." };
  }
}
