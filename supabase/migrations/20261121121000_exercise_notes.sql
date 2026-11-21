-- What I learned about a movement, kept against the movement itself rather than
-- against one session: "a barra escorrega, usar magnésio" is true next Monday too.
-- One note per exercise, so the pair is the key and the app can upsert it blind.

create table public.exercise_notes (
  user_id uuid not null references auth.users (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete cascade,
  text text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, exercise_id)
);

create index exercise_notes_user_idx on public.exercise_notes (user_id, updated_at desc);

create trigger exercise_notes_set_updated_at
  before update on public.exercise_notes
  for each row execute function public.set_updated_at();

alter table public.exercise_notes enable row level security;

create policy exercise_notes_owner on public.exercise_notes
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
