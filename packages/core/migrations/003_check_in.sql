-- One ticket, one entry. Entries refused are not kept.
alter table tickets add column checked_in_at timestamptz;
alter table tickets add column checked_in_by uuid references staff;
alter table tickets add constraint tickets_check_in check ((checked_in_at is null) = (checked_in_by is null));
