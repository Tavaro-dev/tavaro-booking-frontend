/** A sample event, and an admin for the organizer dashboard. Local development only. */
import { readFileSync } from "node:fs";
import { hashPassword } from "../src/auth.ts";
import { db } from "../src/db.ts";

const LOCAL_ADMIN = { email: "admin@tavaro.test", name: "Local Admin", role: "admin", password: "admin@123" };

if (process.env.NODE_ENV === "production") throw new Error("The sample data is for local development only.");
const sql = db();
const { password, ...admin } = LOCAL_ADMIN;
await sql`insert into staff ${sql({ ...admin, password_hash: await hashPassword(password, 1) })} on conflict do nothing`;
await sql.begin(async (tx) => {
  const added = await tx`
    insert into events ${tx({
      id: "sample-evening",
      title: "Sample Evening",
      description: "A sample event for trying the ticket booking flow.",
      about: "This is a sample event, used to preview how a ticketed experience looks and books.",
      category: "Social & Cultural",
      venue: "Tavaro Resorts, Kokapet",
      duration: "2 hours",
      image_alt: "A crowd at an outdoor event",
      status: "published",
    })} on conflict do nothing returning id`;
  const event_id = "sample-evening";
  const [{ bare }] = await tx`select image_id is null as bare from events where id = ${event_id}`;
  if (bare) {
    const [image] = await tx`insert into images ${tx({ type: "image/jpeg", bytes: readFileSync(new URL("sample-event.jpg", import.meta.url)) })} returning id`;
    await tx`update events set image_id = ${image.id} where id = ${event_id}`;
  }
  if (!added.length) return;
  await tx`insert into event_slots ${tx(
    ["2027-02-13T18:00", "2027-02-13T20:30", "2027-02-20T18:00", "2027-02-20T20:30"].map((t) => ({
      event_id,
      starts_at: `${t}:00+05:30`,
      capacity: 40,
    })),
  )}`;
  await tx`insert into ticket_types ${tx([
    { event_id, name: "Single Ticket", description: "One seat.", price: 80000, admits: 1, quantity: null, position: 1 },
    { event_id, name: "Couple Ticket", description: "Two seats together.", price: 140000, admits: 2, quantity: null, position: 2 },
    { event_id, name: "For 5 People", description: "A reserved table for five.", price: 320000, admits: 5, quantity: 4, position: 3 },
  ])}`;
});
await sql.end();
