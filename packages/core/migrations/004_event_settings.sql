-- What the event builder sets up beyond dates and prices. The shapes are in src/offer.ts, which checks them on the way in.
alter table events add column goes_live_at timestamptz; -- null = as soon as it is published
alter table events add column settings jsonb not null default '{}';
alter table ticket_types add column rules jsonb not null default '{}';

-- Free tickets, and bookings that come to nothing.
alter table ticket_types drop constraint ticket_types_price_check;
alter table ticket_types add constraint ticket_types_price_check check (price >= 0);
alter table orders drop constraint orders_total_check;
alter table orders add constraint orders_total_check check (total >= 0);
alter table orders drop constraint orders_provider_check;
alter table orders add constraint orders_provider_check check (provider in ('test', 'razorpay', 'free'));

-- Copied when booking, like the prices. In paise.
alter table order_items add column discount int not null default 0 check (discount >= 0); -- off the whole line
alter table orders add column fee int not null default 0 check (fee >= 0); -- the payment fee, when the guest pays it
alter table orders add column extras jsonb not null default '[]'; -- add-ons and donations: [{id, name, price, count}]
alter table orders add column promos jsonb not null default '[]'; -- [{id, tickets}], to count against a discount's limit
alter table orders add column answers jsonb not null default '[]'; -- [{id, n, question, value}]
