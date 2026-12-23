# What booking-backend needs for guest lists and the gate's Guests tab

The pages are built and switched off. Add the endpoints below, then set `GUESTS_READY` to `true` in `packages/core/src/rules.ts`.
All of them need a signed-in staff member. The working Postgres version, with its tests, is in commit `50d1e32` (`packages/core/src/gate.ts` and `organizer.ts`).
The exact shapes are the types in today's `gate.ts`, `organizer.ts` and `rules.ts`.

## Gate (admin, organizer, gate)

| Endpoint under `/api/v1/store/gate/slots/:slotId` | Sends | Returns |
|---|---|---|
| `GET /` and the list at `/store/gate/slots` | | also `listed` (people on the event's guest lists) and `listArrived` (how many are in for this date) |
| `POST /check-in` | `{ code }` | for `enter`, also `id` (ticket), `section`, `extras` (add-ons, not donations) and `others` (the booking's ticket ids not in yet) |
| `POST /guests` | `{ search }` | `{ guests: GateGuest[], more }`: at most 50, by name. Search looks in name, email, phone, booking code and list name. Never return the email or phone |
| `PUT /arrivals` | `{ tickets, arrived }` | the ids it changed. Tickets already so, cancelled or for another date are left alone |

- A ticket id is the ticket's uuid, or `list:<guest id>:<place>` for someone on a guest list (place 1 is the guest, the rest their extra people).
- Lock the tickets in `check-in` and `arrivals`, always in id order, so two gates can't let one ticket in twice or block each other.
- Write each undo to the audit log, as it wipes who let the guest in and when.

## Guest lists (admin, organizer)

| Endpoint | Sends | Returns |
|---|---|---|
| `GET /api/v1/store/manage/events/:id/guest-lists` | | `GuestList[]`, in the order they were made |
| `POST /api/v1/store/manage/events/:id/guest-lists` | one `ListChange`: `save`, `delete`, `add` or `remove` | nothing |
| `POST /api/v1/store/manage/built` | the payload also has `lists` | save them the first time only; later changes are made on the event's page |

- Lock the list while adding, so two people can't go over its limit (`most` counts guests and their extra people).
- At most 50 lists an event and 2,000 guests a list. List guests use up no tickets.
- Someone who has arrived can't be removed, nor their list deleted: "Someone here has already arrived, so this has to stay."

## Tables

```sql
-- People who come without a ticket: press, artists, sponsors, friends. They take no capacity and may come on any date.
create table guest_lists (
  id uuid primary key default gen_random_uuid(),
  event_id text not null references events on delete cascade,
  name text not null,
  most int check (most > 0), -- people on it; null = no limit
  position int generated always as identity -- in the order they were made
);
create unique index guest_lists_name on guest_lists (event_id, lower(name));

create table list_guests (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references guest_lists on delete cascade,
  name text not null,
  email text not null default '',
  plus int not null default 0 check (plus between 0 and 20), -- extra people they bring
  position int generated always as identity -- in the order they were added
);
create unique index list_guests_who on list_guests (list_id, lower(name), lower(email));

-- One row for each person who came in: place 1 is the guest, the rest are their extra people.
-- No cascade: someone who has arrived can't be taken off a list.
create table list_entries (
  guest_id uuid not null references list_guests,
  slot_id uuid not null references event_slots,
  place int not null check (place > 0),
  at timestamptz not null default clock_timestamp(),
  staff_id uuid not null references staff,
  primary key (guest_id, slot_id, place)
);
create index list_entries_slot on list_entries (slot_id);
```
