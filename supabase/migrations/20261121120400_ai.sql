-- Coach conversation, phase reports and what the AI cost.

create table public.coach_messages (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  role coach_role not null,
  content text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index coach_messages_user_created_idx on public.coach_messages (user_id, created_at desc);

create trigger coach_messages_set_updated_at
  before update on public.coach_messages
  for each row execute function public.set_updated_at();

-- A running summary of the conversation, so the coach keeps context without
-- resending every message.
create table public.coach_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  summary text,
  summarized_through timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger coach_state_set_updated_at
  before update on public.coach_state
  for each row execute function public.set_updated_at();

create table public.phase_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  program_id uuid not null references public.programs (id) on delete cascade,
  report jsonb not null,
  user_comments text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, program_id)
);

create index phase_reports_program_idx on public.phase_reports (program_id);

create trigger phase_reports_set_updated_at
  before update on public.phase_reports
  for each row execute function public.set_updated_at();

create table public.phase_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  program_id uuid not null references public.programs (id) on delete cascade,
  status phase_review_status not null default 'pending',
  coach_summary text,
  proposed_program_id uuid references public.programs (id) on delete set null,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, program_id)
);

create index phase_reviews_program_idx on public.phase_reviews (program_id);
create index phase_reviews_proposed_idx on public.phase_reviews (proposed_program_id);

create trigger phase_reviews_set_updated_at
  before update on public.phase_reviews
  for each row execute function public.set_updated_at();

create table public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  function text not null,
  model text not null,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  cache_read_tokens integer not null default 0,
  cache_write_tokens integer not null default 0,
  cost_usd numeric(10, 6) not null default 0,
  created_at timestamptz not null default now()
);

create index ai_usage_user_created_idx on public.ai_usage (user_id, created_at desc);
