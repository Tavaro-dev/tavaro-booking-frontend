-- Money is in paise. Times are stored with their zone and shown in India time.
create table events (
  id text primary key check (id ~ '^[a-z0-9-]+$'), -- also its address: /events/<id>
  title text not null,
  description text not null,
  category text not null,
  venue text not null,
  duration text,
  image_src text not null, -- a path on the landing site
  image_alt text not null,
  status text not null default 'draft' check (status in ('draft', 'published', 'cancelled')),
  created_at timestamptz not null default now()
);

create table event_slots (
  id uuid primary key default gen_random_uuid(),
  event_id text not null references events,
  starts_at timestamptz not null,
  capacity int not null check (capacity >= 0), -- people
  unique (event_id, starts_at)
);

create table ticket_types (
  id uuid primary key default gen_random_uuid(),
  event_id text not null references events,
  name text not null,
  description text not null default '',
  price int not null check (price > 0),
  admits int not null default 1 check (admits between 1 and 20), -- people, so QR codes, per ticket
  quantity int check (quantity >= 0), -- per slot; null = only the slot's capacity limits it
  position int not null default 0
);

create table orders (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,  -- the reference guests quote
  token text not null unique, -- the secret in the order page's address
  slot_id uuid not null references event_slots,
  status text not null default 'pending' check (status in ('pending', 'paid', 'cancelled', 'refund_due')),
  name text not null, email text not null, phone text not null,
  address text not null, city text not null, state text not null, postal text not null,
  total int not null check (total > 0),
  hold_expires_at timestamptz not null, -- a pending order keeps its places until then
  provider text not null check (provider in ('test', 'razorpay')),
  provider_order_id text unique,
  provider_payment_id text unique,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);
create index on orders (slot_id, status);

-- Name, price and admits are copied, so later edits to a ticket type never change a past order.
create table order_items (
  order_id uuid not null references orders on delete cascade,
  ticket_type_id uuid not null references ticket_types,
  name text not null,
  price int not null,
  admits int not null,
  count int not null check (count > 0),
  primary key (order_id, ticket_type_id)
);

create table tickets (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders,
  ticket_type_id uuid not null references ticket_types,
  code text not null unique, -- what the QR holds
  position int not null,
  unique (order_id, position)
);
