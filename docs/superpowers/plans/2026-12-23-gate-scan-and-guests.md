# Gate app: Scan and Guests tabs

**Goal:** gate staff see where a guest sits and what they bought, let a whole group in at once, find a guest by name, and undo a mistake.

**Reference:** Eventbrite Organizer app (Check In, Orders search). Left out: Sell, Refund Requests, Dashboard charts (organizer's job), Guest Lists (still sample data).

## Decisions
- Every person still has their own ticket. "Let in the other 4" marks the rest of that booking.
- Offered only after a ticket that was good. A used ticket never offers it: it may be a copied picture.
- Undo clears the entry, so it is written to `audit_log` (`ticket.undo`). Repeating a let-in or undo changes nothing.
- Guest search runs on the server by name, email, phone or booking code. Email and phone are never sent to the gate, and the search goes in the request body, not the address.
- Donations are left out of the add-ons shown. Answers show in Guests only.
- The tabs switch without the server, so they work with no signal. Requests stay plain fetch.

- A plain entry moves on by itself after 3 seconds; one with a group, section or add-ons waits for a tap. The ticket just let in is ignored until it leaves the camera.
- The light button shows only where the phone's browser offers it.
- A date stays under Today for 8 hours after it starts, so one that runs past midnight isn't lost.

## Tasks
1. `packages/core/src/gate.ts` (tests in `organizer.test.ts`)
   - `checkIn` "enter" adds `id`, `section`, `extras: {name, count}[]`, `others: string[]` (tickets of the booking not in yet)
   - `setArrived(staffId, slotId, ticketIds, arrived): Promise<string[]>` returns the tickets it changed; only paid ones for that date
   - `findGuests(slotId, search): Promise<{ guests: GateGuest[]; more: boolean }>`, at most 50, by name
2. `apps/scanner/app/api/gate/[id]/guests/route.ts`: POST searches, PUT lets in or undoes. Staff only, JSON only.
3. `Gate.tsx` (tabs), `Scanner.tsx` (result), `Guests.tsx` (search).

## Most likely to go wrong
- Two gates let the same group in; a booking cancelled mid-way; ticket ids from another date; a typed phone number with spaces; signal lost during a group entry.
