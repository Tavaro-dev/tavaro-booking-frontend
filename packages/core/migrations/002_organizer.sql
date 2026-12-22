create table staff (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email)),
  name text not null,
  role text not null check (role in ('admin', 'organizer', 'gate')),
  password_hash text not null,
  active boolean not null default true,
  failed_logins int not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);

create table sessions (
  token_hash text primary key, -- a copy of the database can't be used to sign in
  staff_id uuid not null references staff on delete cascade,
  expires_at timestamptz not null
);

-- Who did what. Rows are only ever added.
create table audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  staff_id uuid references staff,
  action text not null,
  target text not null,
  detail jsonb
);

-- Event photos live in the database: a few dozen small files, backed up with everything else.
create table images (
  id uuid primary key default gen_random_uuid(),
  type text not null,
  bytes bytea not null
);

alter table events drop column image_src;
alter table events add column image_id uuid references images;
alter table events add column about text not null default '';

alter table orders drop constraint orders_status_check;
alter table orders add constraint orders_status_check check (status in ('pending', 'paid', 'cancelled', 'refund_due', 'refunded'));
