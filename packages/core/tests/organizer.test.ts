import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { changePassword, getStaff, signIn } from "../src/auth.ts";
import { db } from "../src/db.ts";
import { getEvents, getImage, getPublicEvents } from "../src/events.ts";
import { confirmPayment, getOrder, OrderError, placeOrder, setProviderOrder } from "../src/orders.ts";
import { checkIn, findGuests, listGateSlots, setArrived } from "../src/gate.ts";
import * as org from "../src/organizer.ts";

assert.match(process.env.DATABASE_URL ?? "", /_test$/, "Tests wipe the database: use one whose name ends in _test");
const sql = db();
const buyer = { name: "Test Guest", email: "guest@example.test", phone: "9000000000", address: "1 Test Road", city: "Hyderabad", state: "Telangana", postal: "500075" };
const event = { title: "Café Night!", category: "Music", venue: "Tavaro", duration: "", description: "Short", about: "Long", imageAlt: "A stage" };
const photo = { bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2]) };
const single = { name: "Single", description: "", price: "800.50", admits: "1", quantity: "" };
let me: string, password: string;

/** Tomorrow, `days` on, as the date field gives it: India time without a zone. */
const local = (days = 1) => new Date(Date.now() + days * 86_400_000 + 5.5 * 3_600_000).toISOString().slice(0, 16);

async function published(capacity = "5") {
  const id = await org.createEvent(me, event, photo);
  await org.addSlot(me, id, { startsAt: local(), capacity });
  await org.addTicketType(me, id, single);
  await org.publishEvent(me, id);
  const [e] = await getEvents(id);
  const book = async (count = 1, pay = true) => {
    const order = await placeOrder({ slotId: e.slots[0].id, items: [{ ticketTypeId: e.ticketTypes[0].id, count }], buyer }, "test");
    await setProviderOrder(order.id, `po_${order.id}`);
    const paid = () => confirmPayment({ provider: "test", providerOrderId: `po_${order.id}`, paymentId: `pay_${order.id}`, amount: order.total });
    if (pay) await paid();
    return { ...order, paid };
  };
  return { id, slot: e.slots[0].id, type: e.ticketTypes[0].id, book };
}

before(() => { console.error = () => {}; });
beforeEach(async () => {
  await sql`truncate events, event_slots, ticket_types, orders, order_items, tickets, images, staff, sessions, audit_log cascade`;
  password = await org.addStaff(null, { name: "Me", email: "Me@Tavaro.test", role: "admin" });
  [{ id: me }] = await sql<{ id: string }[]>`select id from staff`;
});
after(() => sql.end());

test("an event goes on sale only once it is complete", async () => {
  const id = await org.createEvent(me, event, null);
  assert.equal(id, "cafe-night");
  await assert.rejects(org.publishEvent(me, id), /a photo and a date still to come and a ticket type/);
  assert.equal((await getPublicEvents()).length, 0);
  await org.updateEvent(me, id, event, photo);
  await org.addSlot(me, id, { startsAt: local(), capacity: "5" });
  await org.addTicketType(me, id, single);
  await org.publishEvent(me, id);
  const [e] = await getPublicEvents();
  assert.equal(e.ticketTypes[0].price, 80050);
  assert.equal((await getImage(e.imageSrc.replace("/photos/", "")))?.type, "image/jpeg");
  assert.notEqual(await org.createEvent(me, event, null), id); // same title, its own address
});

test("dates typed in are India time", async () => {
  const id = await org.createEvent(me, event, null);
  await org.addSlot(me, id, { startsAt: "2099-01-01T18:00", capacity: "5" });
  assert.equal((await org.getEventAdmin(id))?.slots[0].startsAt.toISOString(), "2099-01-01T12:30:00.000Z");
});

test("bad input is refused in plain words", async () => {
  const id = await org.createEvent(me, event, null);
  await assert.rejects(org.addTicketType(me, id, { ...single, price: "-5" }), OrderError);
  await assert.rejects(org.addTicketType(me, id, { ...single, price: "0" }), OrderError);
  await assert.rejects(org.addSlot(me, id, { startsAt: "2020-01-01T10:00", capacity: "5" }), OrderError);
  await assert.rejects(org.createEvent(me, event, { bytes: new TextEncoder().encode("<svg onload=alert(1)>") }), OrderError);
});

test("capacity can't drop below what is booked or being paid for", async () => {
  const e = await published();
  await e.book(2);
  await e.book(1, false);
  await assert.rejects(org.setCapacity(me, e.slot, { capacity: "2" }), /3 places/);
  await org.setCapacity(me, e.slot, { capacity: "3" });
  await assert.rejects(e.book(1), OrderError);
});

test("dates and tickets with bookings can't be deleted, nor a published event's last ones", async () => {
  const e = await published();
  await assert.rejects(org.deleteSlot(me, e.slot), /at least one/);
  await e.book();
  await org.addSlot(me, e.id, { startsAt: local(2), capacity: "5" });
  await assert.rejects(org.deleteSlot(me, e.slot), /has bookings/);
  await assert.rejects(org.deleteTicketType(me, e.type), /has bookings/);
});

test("a price change leaves past bookings and their revenue alone", async () => {
  const e = await published();
  await e.book(2);
  await e.book(1, false); // held, not revenue
  await org.updateTicketType(me, e.type, { ...single, name: "Renamed", price: "1000" });
  const [summary] = await org.listEvents();
  assert.deepEqual([summary.sold, summary.revenue, summary.capacity], [2, 160100, 5]);
  const admin = await org.getEventAdmin(e.id);
  assert.deepEqual([admin?.slots[0].sold, admin?.slots[0].held, admin?.slots[0].revenue, admin?.ticketTypes[0].revenue], [2, 1, 160100, 160100]);
  assert.match((await org.listBookings(e.id))[0].tickets, /Single × 2/);
});

test("taking an event off sale stops new bookings but honours a payment under way", async () => {
  const e = await published();
  const open = await e.book(1, false);
  await org.unpublishEvent(me, e.id);
  await assert.rejects(e.book(), OrderError);
  assert.equal(await open.paid(), "paid");
});

test("cancelling an event makes every paid booking due a refund, even one paying right then", async () => {
  const e = await published();
  const done = await e.book();
  const open = await e.book(1, false);
  await Promise.all([org.cancelEvent(me, e.id), open.paid()]);
  assert.equal((await getOrder(done.token))?.status, "refund_due");
  assert.equal((await getOrder(open.token))?.status, "refund_due");
  assert.equal((await org.listEvents())[0].revenue, 0);
  await org.markRefunded(me, done.id);
  await assert.rejects(org.markRefunded(me, done.id), OrderError);
  await assert.rejects(org.publishEvent(me, e.id), OrderError);
});

test("cancelling one booking frees its places", async () => {
  const e = await published("1");
  const first = await e.book();
  await assert.rejects(e.book(), OrderError);
  await org.cancelBooking(me, first.id);
  await e.book();
});

test("bookings are searched as plain text", async () => {
  const e = await published();
  const { code } = await e.book();
  for (const q of ["", "GUEST@", code.toLowerCase(), "90000"]) assert.equal((await org.listBookings(e.id, q)).length, 1);
  for (const q of ["%", "_", "'"]) assert.equal((await org.listBookings(e.id, q)).length, 0);
});

test("sign-in: right password only, locked after five misses, closed accounts are out at once", async () => {
  const session = await signIn(" ME@tavaro.test", password);
  assert.equal((await getStaff(session!.token))?.role, "admin");
  assert.equal(await getStaff("made-up"), undefined);
  assert.equal(await signIn("nobody@tavaro.test", password), undefined);
  await assert.rejects(org.setStaffActive(me, me, false), OrderError);
  await sql`insert into staff (email, name, role, password_hash) select 'b@tavaro.test', 'B', 'admin', password_hash from staff`;
  const [{ id: other }] = await sql<{ id: string }[]>`select id from staff where email = 'b@tavaro.test'`;
  await org.setStaffActive(other, me, false);
  assert.equal(await getStaff(session!.token), undefined);
  assert.equal(await signIn("me@tavaro.test", password), undefined);
  for (let i = 0; i < 5; i++) assert.equal(await signIn("b@tavaro.test", "wrong"), undefined);
  assert.equal(await signIn("b@tavaro.test", password), undefined);
});

test("changing a password signs out every session", async () => {
  const session = await signIn("me@tavaro.test", password);
  await assert.rejects(changePassword(me, "wrong", "a-long-new-password"), OrderError);
  await assert.rejects(changePassword(me, password, "short"), OrderError);
  await changePassword(me, password, "a-long-new-password");
  assert.equal(await getStaff(session!.token), undefined);
  assert.ok(await signIn("me@tavaro.test", "a-long-new-password"));
});

test("every change is on record", async () => {
  const e = await published();
  await org.unpublishEvent(me, e.id);
  const log = await sql<{ action: string }[]>`select action from audit_log order by id`;
  assert.deepEqual(log.map((l) => l.action), ["staff.add", "event.create", "slot.add", "ticket.add", "event.publish", "event.unpublish"]);
});

const codes = async (order: { token: string }) => (await getOrder(order.token))!.tickets.map((t) => t.code);

test("a ticket lets one person in, once, however many gates scan it", async () => {
  const e = await published();
  const [first, second] = await codes(await e.book(2));
  const results = await Promise.all(Array.from({ length: 8 }, () => checkIn(me, e.slot, first)));
  assert.equal(results.filter((r) => r.outcome === "enter").length, 1);
  assert.equal(results.filter((r) => r.outcome === "used").length, 7);
  const again = await checkIn(me, e.slot, first);
  assert.ok(again.outcome === "used" && again.by === "Me" && again.secondsAgo < 60);
  const { id, ...entered } = (await checkIn(me, e.slot, ` ${second.toLowerCase().match(/.{4}/g)!.join(" ")} `)) as { id: string };
  assert.ok(id);
  assert.deepEqual(entered, { outcome: "enter", guest: "Test Guest", ticket: "Single", position: 2, of: 2, section: "", extras: [], others: [] });
});

test("only a paid ticket for this date gets in, and a refusal doesn't use it up", async () => {
  const e = await published();
  await org.addSlot(me, e.id, { startsAt: local(2), capacity: "5" });
  const other = (await getEvents(e.id))[0].slots.find((s) => s.id !== e.slot)!.id;
  const order = await e.book();
  const [code] = await codes(order);
  assert.equal((await checkIn(me, other, code)).outcome, "wrong-date");
  for (const junk of ["", "https://example.com/pay", "0".repeat(16), order.code, "x".repeat(5000)]) assert.equal((await checkIn(me, e.slot, junk)).outcome, "unknown");
  await org.unpublishEvent(me, e.id); // off sale, tickets still good
  assert.equal((await checkIn(me, e.slot, code)).outcome, "enter");
  const [late] = await sql<{ code: string }[]>`select code from tickets`;
  await org.cancelBooking(me, order.id);
  assert.equal((await checkIn(me, e.slot, late.code)).outcome, "cancelled");
});

test("an event that began this evening is still today's after midnight", async () => {
  const e = await published();
  await sql`update event_slots set starts_at = now() - interval '7 hours' where id = ${e.slot}`;
  assert.equal((await listGateSlots(e.slot))[0].today, true);
});

test("the rest of a group goes in together, once, and a mistake can be undone", async () => {
  const e = await published("20");
  const order = await e.book(3);
  const [first] = await codes(order);
  const entered = await checkIn(me, e.slot, first);
  assert.ok(entered.outcome === "enter" && entered.others.length === 2);
  const gates = await Promise.all(Array.from({ length: 6 }, () => setArrived(me, e.slot, entered.others, true)));
  assert.equal(gates.flat().length, 2); // however many gates tap it
  assert.equal((await listGateSlots(e.slot))[0].arrived, 3);
  assert.deepEqual(await setArrived(me, e.slot, [entered.id], false), [entered.id]);
  assert.deepEqual(await setArrived(me, e.slot, [entered.id], false), []);
  const log = await sql`select staff_id, target, detail from audit_log where action = 'ticket.undo'`;
  assert.deepEqual([...log], [{ staff_id: me, target: order.id, detail: { tickets: 1 } }]);
  assert.equal((await checkIn(me, e.slot, first)).outcome, "enter");
});

test("only paid tickets for this date can be let in by hand", async () => {
  const e = await published("20");
  await org.addSlot(me, e.id, { startsAt: local(2), capacity: "5" });
  const other = (await getEvents(e.id))[0].slots.find((s) => s.id !== e.slot)!.id;
  const order = await e.book();
  const [{ id }] = await sql<{ id: string }[]>`select id from tickets`;
  assert.deepEqual(await setArrived(me, other, [id], true), []);
  assert.deepEqual(await setArrived(me, e.slot, ["nonsense"], true), []);
  await org.cancelBooking(me, order.id);
  assert.deepEqual(await setArrived(me, e.slot, [id], true), []);
  assert.equal((await findGuests(e.slot, "")).guests.length, 0);
});

test("a guest is found by name, email, phone or booking, without showing the gate their contacts", async () => {
  const e = await published("20");
  const order = await e.book(2);
  for (const q of ["", "test g", " GUEST@example", "90000 00000", "+90000", order.code.toLowerCase()]) assert.equal((await findGuests(e.slot, q)).guests.length, 1, q);
  for (const q of ["%", "nobody", "()"]) assert.equal((await findGuests(e.slot, q)).guests.length, 0, q);
  const { guests: [g], more } = await findGuests(e.slot, "");
  assert.deepEqual([g.name, g.code, g.tickets.map((t) => [t.name, t.position, t.at]), more], ["Test Guest", order.code, [["Single", 1, null], ["Single", 2, null]], false]);
  assert.doesNotMatch(JSON.stringify(g), /example\.test|9000000000/);
});

test("people on a guest list come in at the gate, once each, on any date", async () => {
  const e = await published();
  await org.addSlot(me, e.id, { startsAt: local(2), capacity: "5" });
  const other = (await getEvents(e.id))[0].slots.find((s) => s.id !== e.slot)!.id;
  const edit = (x: object) => org.changeGuestLists(me, e.id, x);
  await edit({ do: "save", id: "", name: "Press", most: 4 });
  const [{ id }] = await org.listGuestLists(e.id);
  await edit({ do: "add", id, guests: [{ name: "Asha Rao", email: "asha@example.test", plus: 2 }] });
  await assert.rejects(edit({ do: "add", id, guests: [{ name: "Ravi", email: "", plus: 1 }] }), /takes 4/);
  await assert.rejects(edit({ do: "save", id, name: "Press", most: 2 }), /takes 2/);
  await assert.rejects(edit({ do: "save", id: "", name: "PRESS", most: null }), /already exists/);
  await assert.rejects(edit({ do: "add", id, guests: [{ name: "asha rao", email: "ASHA@example.test", plus: 0 }] }), /already exists/);

  for (const q of ["asha", "press", "asha@example"]) assert.equal((await findGuests(e.slot, q)).guests.length, 1, q);
  const { guests: [g] } = await findGuests(e.slot, "");
  assert.deepEqual([g.list, g.tickets.map((t) => [t.name, t.at])], ["Press", [["Guest", null], ["Extra person", null], ["Extra person", null]]]);
  assert.doesNotMatch(JSON.stringify(g), /example/);

  const ids = g.tickets.map((t) => t.id);
  const gates = await Promise.all(Array.from({ length: 6 }, () => setArrived(me, e.slot, ids, true)));
  assert.equal(gates.flat().length, 3);
  assert.deepEqual(await setArrived(me, e.slot, [ids[0].replace(/1$/, "9"), "list:x:1"], true), []);
  const [slot] = await listGateSlots(e.slot);
  assert.deepEqual([slot.arrived, slot.sold, slot.listArrived, slot.listed], [0, 0, 3, 3]);
  assert.equal((await setArrived(me, other, ids, true)).length, 3); // ticked off on each date

  const guest = (await org.listGuestLists(e.id))[0].guests[0];
  assert.equal(guest.arrived, 6);
  await assert.rejects(edit({ do: "remove", id, guest: guest.id }), /already arrived/);
  await assert.rejects(edit({ do: "delete", id }), /already arrived/);
  for (const at of [e.slot, other]) assert.equal((await setArrived(me, at, ids, false)).length, 3);
  assert.equal((await setArrived(me, e.slot, ids, false)).length, 0);
  await edit({ do: "remove", id, guest: guest.id });
  await edit({ do: "delete", id });
  assert.equal((await org.listGuestLists(e.id)).length, 0);
});

test("a list can only be changed through its own event", async () => {
  const [a, b] = [await published(), await published()];
  await org.changeGuestLists(me, a.id, { do: "save", id: "", name: "Press", most: null });
  const [{ id }] = await org.listGuestLists(a.id);
  await assert.rejects(org.changeGuestLists(me, b.id, { do: "delete", id }), OrderError);
  await assert.rejects(org.changeGuestLists(me, a.id, { do: "delete", id: "nonsense" }), OrderError);
  const [{ id: other }] = await sql<{ id: string }[]>`insert into list_guests (list_id, name) values (${id}, 'Asha') returning id`;
  assert.deepEqual(await setArrived(me, b.slot, [`list:${other}:1`], true), []);
});

test("attendance counts paid tickets only, the same at the gate and on the dashboard", async () => {
  const e = await published();
  const [code] = await codes(await e.book(2));
  const gone = await e.book();
  await checkIn(me, e.slot, code);
  await checkIn(me, e.slot, (await codes(gone))[0]);
  await org.cancelBooking(me, gone.id);
  const [slot] = await listGateSlots(e.slot);
  assert.deepEqual([slot.arrived, slot.sold], [1, 2]);
  assert.equal((await org.getEventAdmin(e.id))?.slots[0].arrived, 1);
  assert.deepEqual((await org.listBookings(e.id)).map((b) => b.arrived), [1, 1]);
  assert.equal((await listGateSlots("nonsense")).length, 0);
  await org.cancelEvent(me, e.id);
  assert.equal((await listGateSlots()).length, 0);
});

test("an event from the builder goes on sale whole, and can be changed without losing bookings", async () => {
  const [one, two, three] = [local(1), local(2), local(3)];
  const pass = { name: "Couple", description: "", price: "1400", admits: "2", quantity: "3" };
  const built = { id: null, event, capacity: "10", startsAt: [one, two], settings: {}, liveAt: "", tickets: [{ id: null, input: { ...single, quantity: "" }, rules: {} }, { id: null, input: pass, rules: {} }] };
  await assert.rejects(org.saveBuiltEvent(me, built, null), /photo/);
  assert.equal((await sql`select 1 from events`).length, 0); // all or nothing
  const first = await org.saveBuiltEvent(me, built, photo);
  assert.equal(first.id, "cafe-night");
  const [e] = await getEvents(first.id);
  assert.deepEqual([e.slots.map((s) => s.left), e.ticketTypes.map((t) => t.name)], [[10, 10], ["Single", "Couple"]]);

  const order = await placeOrder({ slotId: e.slots[0].id, items: [{ ticketTypeId: first.tickets[1], count: 2 }], buyer }, "test");
  const again = { ...built, id: first.id, tickets: [{ id: first.tickets[0], input: single, rules: {} }, { id: first.tickets[1], input: { ...pass, name: "Pair" }, rules: {} }] };
  await assert.rejects(org.saveBuiltEvent(me, { ...again, startsAt: [two] }, null), /start time you changed has bookings/);
  await assert.rejects(org.saveBuiltEvent(me, { ...again, tickets: again.tickets.slice(0, 1) }, null), /ticket you removed has bookings/);
  await assert.rejects(org.saveBuiltEvent(me, { ...again, capacity: "3" }, null), /4 places/);
  assert.equal((await getEvents(first.id))[0].slots[0].left, 6); // the refused changes left nothing behind

  const second = await org.saveBuiltEvent(me, { ...again, startsAt: [one, three], capacity: "12" }, null);
  assert.deepEqual(second, first);
  const [now] = await getEvents(first.id);
  assert.deepEqual([now.slots.map((s) => s.left), now.ticketTypes.map((t) => t.name)], [[8, 12], ["Single", "Pair"]]);
  assert.equal((await getOrder(order.token))!.items[0].name, "Couple");

  assert.deepEqual(await org.saveBuiltEvent(me, { ...again, tickets: again.tickets.map((t) => ({ ...t, id: null })) }, null), first); // removed and added again
  await org.unpublishEvent(me, first.id);
  await org.saveBuiltEvent(me, again, null);
  assert.equal((await getEvents(first.id)).length, 1); // back on sale
  await org.cancelEvent(me, first.id);
  await assert.rejects(org.saveBuiltEvent(me, again, null), /cancelled/);
});
