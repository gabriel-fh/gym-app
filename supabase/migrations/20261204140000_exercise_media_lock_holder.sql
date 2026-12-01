-- Each run that takes the media lock gets its own id, so a run that lost the lock (it
-- stalled past the stale time and another took over) cannot release the other's lock,
-- and can tell it lost it before writing anything more.
alter table public.exercise_media_lock
  add column holder uuid not null default gen_random_uuid();
