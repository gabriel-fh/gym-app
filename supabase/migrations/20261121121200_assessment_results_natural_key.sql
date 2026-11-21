-- One result per item of an assessment, keyed by (user, program, kind, item_key).
-- The sync queue upserts on that key, so the id has to fill itself in on the insert.
alter table public.assessment_results alter column id set default gen_random_uuid();
