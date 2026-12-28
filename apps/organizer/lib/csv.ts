import { slug } from "./sales.ts";

/** What a downloaded file is called: the event, then what is in it. */
export const fileName = (title: string, what: string) => `${slug(title) || "event"}-${what}.csv`;

// Guests type their own names, so a cell that a spreadsheet would run as a formula is kept as text.
const cell = (v: string | number) => `"${String(v).replace(/^(?=[=+\-@\t\r])/, typeof v === "string" ? "'" : "").replace(/"/g, '""')}"`;
export const toCsv = (rows: (string | number)[][]) => rows.map((r) => r.map(cell).join(",")).join("\n");

/** A download from a route. The first character tells Excel the file is UTF-8. */
export const csvFile = (name: string, rows: (string | number)[][]) =>
  new Response("\ufeff" + toCsv(rows), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name.replace(/[^a-z0-9-]/g, "")}.csv"`, "Cache-Control": "private, no-store" } });

export function downloadCsv(name: string, rows: (string | number)[][]) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\ufeff" + toCsv(rows)], { type: "text/csv" }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}
