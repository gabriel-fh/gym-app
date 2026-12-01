-- The catalog's media script keeps two things here, both for the service role only (row
-- level security on and no policy, so no app account reads or writes them).
--
-- When a file stopped being pointed at: phones keep plans and sessions that name a file
-- for a while after the catalog moves on, so a file is removed a set time after it was
-- retired, not after it was made.
create table public.exercise_media_retired (
  path text primary key,
  retired_at timestamptz not null default now()
);

-- One publication or pruning at a time: a run that points a movement at a file while
-- another is removing files could lose it.
create table public.exercise_media_lock (
  name text primary key,
  taken_at timestamptz not null default now()
);

alter table public.exercise_media_retired enable row level security;
alter table public.exercise_media_lock enable row level security;
