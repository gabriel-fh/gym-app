-- These rows are one per natural key, not one per event: a habit has one count per
-- day and the body has one weight per day. The sync queue upserts them on that key,
-- so the id has to fill itself in on the insert.
alter table public.habit_logs alter column id set default gen_random_uuid();
alter table public.body_metrics alter column id set default gen_random_uuid();
