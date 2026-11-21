-- A program is one phase: its workouts, prescriptions, weekly schedule, assessments
-- and habits. The app only ever reads these tables.

create table public.programs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  phase_number integer not null,
  name text not null,
  goal text,
  goals jsonb not null default '{}'::jsonb,
  coach_notes text,
  starts_on date not null,
  ends_on date not null,
  weeks integer not null,
  status program_status not null default 'proposed',
  source program_source not null default 'chat',
  week_offset integer not null default 0,
  contract_version integer not null default 1,
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint programs_phase_number_positive check (phase_number > 0),
  constraint programs_weeks_range check (weeks between 1 and 52),
  constraint programs_dates_ordered check (ends_on >= starts_on),
  constraint programs_week_offset_range check (week_offset between 0 and 51),
  unique (user_id, phase_number)
);

create index programs_user_status_idx on public.programs (user_id, status);
create index programs_user_starts_on_idx on public.programs (user_id, starts_on);

create trigger programs_set_updated_at
  before update on public.programs
  for each row execute function public.set_updated_at();

create table public.program_workouts (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.programs (id) on delete cascade,
  code text not null,
  name text not null,
  focus text[] not null default '{}',
  estimated_minutes integer,
  warmup jsonb not null default '[]'::jsonb,
  position integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint program_workouts_code_format check (code ~ '^[A-Z]$'),
  constraint program_workouts_minutes_range check (estimated_minutes is null or estimated_minutes between 1 and 300),
  unique (program_id, code)
);

create index program_workouts_program_idx on public.program_workouts (program_id, position);

create trigger program_workouts_set_updated_at
  before update on public.program_workouts
  for each row execute function public.set_updated_at();

create table public.program_workout_exercises (
  id uuid primary key default gen_random_uuid(),
  program_workout_id uuid not null references public.program_workouts (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete restrict,
  position integer not null,
  sets integer,
  reps_min integer,
  reps_max integer,
  seconds_min integer,
  seconds_max integer,
  rest_seconds integer,
  rir_target integer,
  tempo text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pwe_sets_range check (sets is null or sets between 1 and 12),
  constraint pwe_rest_range check (rest_seconds is null or rest_seconds between 0 and 600),
  constraint pwe_rir_range check (rir_target is null or rir_target between 0 and 10),
  constraint pwe_reps_ordered check (reps_min is null or reps_max is null or reps_max >= reps_min),
  constraint pwe_seconds_ordered check (seconds_min is null or seconds_max is null or seconds_max >= seconds_min),
  constraint pwe_reps_positive check ((reps_min is null or reps_min >= 0) and (reps_max is null or reps_max >= 0)),
  constraint pwe_seconds_positive check ((seconds_min is null or seconds_min >= 0) and (seconds_max is null or seconds_max >= 0)),
  unique (program_workout_id, position)
);

create index pwe_workout_idx on public.program_workout_exercises (program_workout_id, position);
create index pwe_exercise_idx on public.program_workout_exercises (exercise_id);

create trigger pwe_set_updated_at
  before update on public.program_workout_exercises
  for each row execute function public.set_updated_at();

-- One week of the phase prescribes something different for one exercise.
create table public.program_week_overrides (
  id uuid primary key default gen_random_uuid(),
  program_workout_exercise_id uuid not null references public.program_workout_exercises (id) on delete cascade,
  week_number integer not null,
  sets integer,
  reps_min integer,
  reps_max integer,
  seconds_min integer,
  seconds_max integer,
  rest_seconds integer,
  rir_target integer,
  tempo text,
  notes text,
  label text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pwo_week_range check (week_number between 1 and 52),
  constraint pwo_sets_range check (sets is null or sets between 1 and 12),
  constraint pwo_rest_range check (rest_seconds is null or rest_seconds between 0 and 600),
  constraint pwo_rir_range check (rir_target is null or rir_target between 0 and 10),
  constraint pwo_reps_ordered check (reps_min is null or reps_max is null or reps_max >= reps_min),
  constraint pwo_seconds_ordered check (seconds_min is null or seconds_max is null or seconds_max >= seconds_min),
  unique (program_workout_exercise_id, week_number)
);

create index pwo_exercise_idx on public.program_week_overrides (program_workout_exercise_id, week_number);

create trigger pwo_set_updated_at
  before update on public.program_week_overrides
  for each row execute function public.set_updated_at();

create table public.program_schedule (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.programs (id) on delete cascade,
  weekday integer not null,
  kind day_kind not null,
  program_workout_id uuid references public.program_workouts (id) on delete cascade,
  title text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint schedule_weekday_range check (weekday between 1 and 7),
  constraint schedule_workout_only_on_workout_day check (
    (kind = 'workout' and program_workout_id is not null)
    or (kind <> 'workout' and program_workout_id is null)
  ),
  unique (program_id, weekday)
);

create index program_schedule_program_idx on public.program_schedule (program_id, weekday);
create index program_schedule_workout_idx on public.program_schedule (program_workout_id);

create trigger program_schedule_set_updated_at
  before update on public.program_schedule
  for each row execute function public.set_updated_at();

-- One calendar date departs from the weekly pattern.
create table public.program_schedule_overrides (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.programs (id) on delete cascade,
  on_date date not null,
  kind day_kind not null,
  program_workout_id uuid references public.program_workouts (id) on delete cascade,
  assessment assessment_kind,
  title text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint schedule_override_workout_only_on_workout_day check (
    (kind = 'workout' and program_workout_id is not null)
    or (kind <> 'workout' and program_workout_id is null)
  ),
  constraint schedule_override_assessment_only_on_assessment_day check (
    (kind = 'assessment' and assessment is not null)
    or (kind <> 'assessment' and assessment is null)
  ),
  unique (program_id, on_date)
);

create index program_schedule_overrides_program_idx on public.program_schedule_overrides (program_id, on_date);
create index program_schedule_overrides_workout_idx on public.program_schedule_overrides (program_workout_id);

create trigger program_schedule_overrides_set_updated_at
  before update on public.program_schedule_overrides
  for each row execute function public.set_updated_at();

create table public.program_assessments (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.programs (id) on delete cascade,
  kind assessment_kind not null,
  due_on date not null,
  notes text,
  rules text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (program_id, kind)
);

create index program_assessments_program_idx on public.program_assessments (program_id);

create trigger program_assessments_set_updated_at
  before update on public.program_assessments
  for each row execute function public.set_updated_at();

-- The initial and the final assessment run the same list, so items hang off the
-- program rather than off one assessment.
create table public.program_assessment_items (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.programs (id) on delete cascade,
  key text not null,
  label text not null,
  unit text not null,
  exercise_id uuid references public.exercises (id) on delete restrict,
  rest_after_seconds integer,
  position integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint assessment_item_rest_range check (rest_after_seconds is null or rest_after_seconds between 0 and 1800),
  unique (program_id, key),
  unique (program_id, position)
);

create index program_assessment_items_program_idx on public.program_assessment_items (program_id, position);
create index program_assessment_items_exercise_idx on public.program_assessment_items (exercise_id);

create trigger program_assessment_items_set_updated_at
  before update on public.program_assessment_items
  for each row execute function public.set_updated_at();

create table public.habits (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.programs (id) on delete cascade,
  name text not null,
  description text,
  times_per_day_min integer not null default 1,
  times_per_day_max integer not null default 1,
  minutes integer,
  video_url text,
  video_kind video_kind,
  position integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint habits_times_range check (times_per_day_min between 1 and 24 and times_per_day_max between times_per_day_min and 24),
  constraint habits_minutes_range check (minutes is null or minutes between 1 and 240),
  unique (program_id, position)
);

create index habits_program_idx on public.habits (program_id, position);

create trigger habits_set_updated_at
  before update on public.habits
  for each row execute function public.set_updated_at();
