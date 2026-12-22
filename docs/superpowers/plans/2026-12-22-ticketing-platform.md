# Tavaro ticketing: plan for three applications

Status: approved 2026-12-22. Stages 1 to 3 built; stage 4 not started.

**Goal:** guests find an event on the Tavaro site, pay for tickets and enter with a QR code; the Tavaro team runs
events and checks guests in.

## Shape

One project folder, `tavaro-booking`, with three separate apps that share one backend and the Tavaro look:

| Part | For | Suggested address |
|---|---|---|
| `apps/customer` | Guests | tickets.tavaro.in |
| `apps/organizer` | Tavaro team | organizer.tavaro.in |
| `apps/scanner` | Gate staff, on a phone | scan.tavaro.in |
| `packages/core` | Shared database, booking rules, payments, tickets | (not public) |
| `packages/ui` | Shared fonts, colours, buttons, steps (split out of `apps/customer` in stage 2, when a second app needs it) | (not public) |

The landing site keeps its Experiences page and event details. "Book Tickets" opens the customer app.

### Approaches considered
1. **One project, three apps, one shared core (recommended).** Each is hosted separately; rules live once.
2. Three unrelated projects: the ticket and price rules get written three times and drift apart.
3. One app with three sections: least work, but the gate and sales tools share an address with the public site.

## What each app does

**Customer:** browse events; choose date, time and tickets; pay; QR tickets on screen and by email; booking history
after signing in with a one-time email code. Booking itself needs no account.

**Organizer:** create, edit, publish and cancel events; ticket types, prices and quantities; sales and revenue;
attendee list with search, CSV export and cancel (resending tickets waits for email, in stage 4). Roles: admin, organizer, gate staff.

**Scanner:** staff sign in and pick the event; the camera reads the QR; clear green (enter), amber (already used, with
the time) or red (invalid, cancelled, wrong event or date); manual code entry; live count of who is in.

## Rules that must hold
- The server sets every price. The browser's total is never trusted.
- Tickets never oversell: starting payment holds them for 10 minutes, then releases them.
- A booking is confirmed only by the payment provider's signed message, handled once even if it is sent twice.
- Paid but no tickets left: refund automatically and tell the guest.
- One QR per person (a couple ticket gives two), holding a random code and no personal details.
- Two scanners reading the same QR at once: exactly one gets "enter".
- Card and UPI details never touch Tavaro's servers.

## Data
events, event_slots, ticket_types, orders, order_items, tickets, check_ins, payments, customers, staff, audit_log

## Tools
Next.js 16 (as on the landing site), PostgreSQL, Razorpay (test mode first), an email provider.

Hosting: its own Docker project on the VPS (`deploy/`), separate from the landing site and the Tavaro backend.
No Redis: Postgres does the holds and locking. No S3: event photos are few and small, so they are kept in Postgres and backed up with it.

## Event data
Moves from the landing site's code into the database, so the team can publish without a developer. The landing site
reads upcoming events from it and keeps its past experiences as they are.

## Build order (each stage works and is tested before the next)
1. **Foundation and customer booking:** folder, shared look, database, one seeded event, booking with test payments,
   QR tickets, link from the landing site.
2. **Organizer:** sign-in, events, prices, inventory, sales, attendees. The landing site reads from the database.
3. **Scanner:** camera scan, check-in, already-used detection, attendance.
4. **Extras and launch:** history sign-in, email, refunds, security review (including a limit on
   how many holds one visitor can open), a rehearsal at a real gate.

Tests come first for price, inventory, payment confirmation and check-in.

## Not in the first version
Seat maps, discount codes, multiple organizer companies, offline scanning (the gate needs a signal), native apps.

## Needed from Tavaro before launch
Razorpay account, email sender, domain addresses, refund policy, ticket terms, GST details for receipts.

## Open: the existing Tavaro backend
The landing site can already talk to a backend ("Tavaro Management": enquiries, photos). Its code is not on this
machine. The plan keeps ticketing separate. If you want it inside that backend, `packages/core` moves there.
