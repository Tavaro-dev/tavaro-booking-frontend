import { listBookings } from "@tavaro/core/organizer";
import { formatWhen } from "@tavaro/ui/format";
import { answerColumns } from "@/lib/answers";
import { paidByText } from "@/lib/phone";
import { requireStaff } from "@/lib/session";

/** Quoted, and with a leading ' where a spreadsheet would otherwise run a guest's "name" as a formula. */
const cell = (value: string | number) => {
  const text = String(value);
  return `"${(typeof value === "string" && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
};

export async function GET(_request: Request, ctx: RouteContext<"/events/[id]/bookings/export">) {
  await requireStaff();
  const { id } = await ctx.params;
  const bookings = await listBookings(id);
  const { heads, cells } = answerColumns(bookings);
  const rows = [
    ["Reference", "Status", "Name", "Email", "Phone", "Address", "City", "State", "PIN code", "Date", "Tickets", "People", "Arrived", "Total (INR)", "Paid at", "Paid by", "Add-ons and donations", "Discount (INR)", "Payment fee (INR)", ...heads],
    ...bookings.map((b) => [b.code, b.status, b.name, b.email, b.phone, b.address, b.city, b.state, b.postal, formatWhen(b.startsAt.toISOString()), b.tickets, b.people, b.arrived, b.total / 100, formatWhen(b.paidAt.toISOString()), paidByText(b.paidBy),
      b.extras.map((x) => `${x.name} x ${x.count}`).join(", "), b.discount / 100, b.fee / 100, ...cells(b)]),
  ];
  // The first character tells Excel the file is UTF-8.
  return new Response("\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="bookings-${id.replace(/[^a-z0-9-]/g, "")}.csv"`, "Cache-Control": "private, no-store" },
  });
}
