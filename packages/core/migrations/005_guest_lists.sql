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
