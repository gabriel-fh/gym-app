-- The read-aloud voice runs on a free monthly allowance of characters. What it spends
-- has to be counted somewhere the function can read before it spends any more, or the
-- allowance turns into a bill without anyone noticing.
create table public.tts_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  message_id uuid not null,
  voice text not null,
  chars integer not null default 0,
  created_at timestamptz not null default now()
);

create index tts_usage_user_created_idx on public.tts_usage (user_id, created_at desc);

alter table public.tts_usage enable row level security;

create policy tts_usage_read on public.tts_usage
  for select to authenticated using ((select auth.uid()) = user_id);
