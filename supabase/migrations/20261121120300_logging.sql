-- Everything the app writes. Ids are generated on the device so an offline write
-- keeps its identity through the sync queue.

create table public.sessions (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  program_id uuid references public.programs (id) on delete set null,
  program_workout_id uuid references public.program_workouts (id) on delete set null,
  kind day_kind not null default 'workout',
  local_date date not null,
  week_number integer,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status session_status not null default 'in_progress',
  effort integer,
  energy integer,
  sleep integer,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sessions_effort_range check (effort is null or effort between 1 and 10),
  constraint sessions_energy_range check (energy is null or energy between 1 and 5),
  constraint sessions_sleep_range check (sleep is null or sleep between 1 and 5),
  constraint sessions_week_range check (week_number is null or week_number between 1 and 52),
  constraint sessions_finished_after_started check (finished_at is null or finished_at >= started_at)
);

create index sessions_user_date_idx on public.sessions (user_id, local_date desc);
create index sessions_user_status_idx on public.sessions (user_id, status);
create index sessions_program_idx on public.sessions (program_id);
create index sessions_workout_idx on public.sessions (program_workout_id);

create trigger sessions_set_updated_at
  before update on public.sessions
  for each row execute function public.set_updated_at();

create table public.session_exercises (
  id uuid primary key,
  session_id uuid not null references public.sessions (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete restrict,
  program_workout_exercise_id uuid references public.program_workout_exercises (id) on delete set null,
  status session_exercise_status not null default 'pending',
  skip_reason text,
  position integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (session_id, position)
);

create index session_exercises_session_idx on public.session_exercises (session_id, position);
create index session_exercises_exercise_idx on public.session_exercises (exercise_id);
create index session_exercises_pwe_idx on public.session_exercises (program_workout_exercise_id);

create trigger session_exercises_set_updated_at
  before update on public.session_exercises
  for each row execute function public.set_updated_at();

create table public.set_logs (
  id uuid primary key,
  session_exercise_id uuid not null references public.session_exercises (id) on delete cascade,
  set_number integer not null,
  side body_side,
  reps integer,
  seconds integer,
  added_load_kg numeric(5, 2),
  rir integer,
  rest_planned_seconds integer,
  completed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint set_logs_set_number_range check (set_number between 1 and 50),
  constraint set_logs_reps_range check (reps is null or reps between 0 and 1000),
  constraint set_logs_seconds_range check (seconds is null or seconds between 0 and 7200),
  constraint set_logs_rir_range check (rir is null or rir between 0 and 10),
  constraint set_logs_load_range check (added_load_kg is null or added_load_kg between 0 and 500),
  constraint set_logs_rest_range check (rest_planned_seconds is null or rest_planned_seconds between 0 and 600),
  unique (session_exercise_id, set_number, side)
);

create index set_logs_session_exercise_idx on public.set_logs (session_exercise_id, set_number);

create trigger set_logs_set_updated_at
  before update on public.set_logs
  for each row execute function public.set_updated_at();

create table public.assessment_results (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  program_id uuid not null references public.programs (id) on delete cascade,
  kind assessment_kind not null,
  item_key text not null,
  value numeric(10, 2),
  unit text not null,
  local_date date not null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, program_id, kind, item_key)
);

create index assessment_results_user_program_idx on public.assessment_results (user_id, program_id, kind);

create trigger assessment_results_set_updated_at
  before update on public.assessment_results
  for each row execute function public.set_updated_at();

create table public.habit_logs (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  habit_id uuid not null references public.habits (id) on delete cascade,
  local_date date not null,
  count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint habit_logs_count_range check (count between 0 and 24),
  unique (user_id, habit_id, local_date)
);

create index habit_logs_user_date_idx on public.habit_logs (user_id, local_date desc);
create index habit_logs_habit_idx on public.habit_logs (habit_id);

create trigger habit_logs_set_updated_at
  before update on public.habit_logs
  for each row execute function public.set_updated_at();

create table public.body_metrics (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  local_date date not null,
  weight_kg numeric(5, 2),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint body_metrics_weight_range check (weight_kg is null or weight_kg between 20 and 400),
  unique (user_id, local_date)
);

create index body_metrics_user_date_idx on public.body_metrics (user_id, local_date desc);

create trigger body_metrics_set_updated_at
  before update on public.body_metrics
  for each row execute function public.set_updated_at();

-- Pain and difficulty notes. Health-adjacent: never logged, never sent to an error tool.
create table public.issues (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  program_id uuid references public.programs (id) on delete set null,
  session_id uuid references public.sessions (id) on delete set null,
  exercise_id uuid references public.exercises (id) on delete set null,
  local_date date not null,
  type issue_type not null,
  body_area text,
  intensity integer,
  text text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint issues_intensity_range check (intensity is null or intensity between 0 and 10)
);

create index issues_user_date_idx on public.issues (user_id, local_date desc);
create index issues_program_idx on public.issues (program_id);
create index issues_session_idx on public.issues (session_id);
create index issues_exercise_idx on public.issues (exercise_id);

create trigger issues_set_updated_at
  before update on public.issues
  for each row execute function public.set_updated_at();

create table public.phase_notes (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  program_id uuid not null references public.programs (id) on delete cascade,
  local_date date not null,
  text text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index phase_notes_user_program_idx on public.phase_notes (user_id, program_id, local_date desc);

create trigger phase_notes_set_updated_at
  before update on public.phase_notes
  for each row execute function public.set_updated_at();

create table public.day_changes (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  program_id uuid references public.programs (id) on delete set null,
  local_date date not null,
  kind day_change_kind not null,
  moved_to date,
  reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint day_changes_moved_to_present check ((kind = 'moved') = (moved_to is not null)),
  unique (user_id, local_date)
);

create index day_changes_user_date_idx on public.day_changes (user_id, local_date desc);
create index day_changes_program_idx on public.day_changes (program_id);

create trigger day_changes_set_updated_at
  before update on public.day_changes
  for each row execute function public.set_updated_at();
