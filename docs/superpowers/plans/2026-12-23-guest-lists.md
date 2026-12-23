# Real guest lists

**Goal:** the team makes guest lists for an event on sale; gate staff find those people and let them in.

## Decisions
- People on a list come free, need no QR code and use no capacity. They may come on every date, and are ticked off on each.
- One row in `list_entries` for each person who came in, so a guest with two extra people works at the gate like a booking of three.
- The gate count stays tickets only, as on the dashboard. List arrivals are said beside it.
- Someone who has arrived can't be taken off a list; the database refuses it.
- The organizer's existing screen is reused: in a trial event it changes the browser's copy, on a real event it calls the server.
- Lists made in a trial go across when the event is first published. After that they are changed on the event's own page only.
- The gate can search by email but is never sent it.

## Pieces
1. `005_guest_lists.sql`; `changeGuestLists`, `listGuestLists` in `organizer.ts`; `lists` in `BuiltEventSchema`
2. `gate.ts`: list people in `findGuests` and `setArrived` (ids `list:<guest>:<place>`), `listed` and `listArrived` in `listGateSlots`
3. Organizer: `/events/[id]/guest-lists`, menu links
4. Scanner: Guests tab and the count
