import ui from "@/components/ui.module.css";
import admin from "@tavaro/ui/admin.module.css";
import { CustomersList } from "@/components/CustomersList";
import { customersOf, SORTS } from "@/lib/customer-page";
import { requireStaff } from "@/lib/session";
import { indiaNow } from "@/lib/tickets";

export const metadata = { title: "Customers | Tavaro Organizer" };

export default async function CustomersPage(props: PageProps<"/customers">) {
  await requireStaff();
  const found = await customersOf(await props.searchParams);
  if (found.all.back + found.all.once + found.all.quiet + found.all.none) return <CustomersList {...found} sorts={SORTS} now={indiaNow()} />;
  return (
    <>
      <div className={admin.head}><h1 className="display-3">Customers</h1></div>
      <section className={ui.blank}>
        <h2>No customers yet</h2>
        <p>People who book your events will show up here.</p>
      </section>
    </>
  );
}
