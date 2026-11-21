-- Row level security on every table. The catalog is readable by any signed-in
-- user; everything else is reachable only by its owner, and program tables are
-- read-only for the app: they are written by import_program with the service role.
-- auth.uid() is wrapped in a scalar subquery so the planner evaluates it once per
-- query instead of once per row.

alter table public.exercises enable row level security;
alter table public.profiles enable row level security;
alter table public.programs enable row level security;
alter table public.program_workouts enable row level security;
alter table public.program_workout_exercises enable row level security;
alter table public.program_week_overrides enable row level security;
alter table public.program_schedule enable row level security;
alter table public.program_schedule_overrides enable row level security;
alter table public.program_assessments enable row level security;
alter table public.program_assessment_items enable row level security;
alter table public.habits enable row level security;
alter table public.sessions enable row level security;
alter table public.session_exercises enable row level security;
alter table public.set_logs enable row level security;
alter table public.assessment_results enable row level security;
alter table public.habit_logs enable row level security;
alter table public.body_metrics enable row level security;
alter table public.issues enable row level security;
alter table public.phase_notes enable row level security;
alter table public.day_changes enable row level security;
alter table public.coach_messages enable row level security;
alter table public.coach_state enable row level security;
alter table public.phase_reports enable row level security;
alter table public.phase_reviews enable row level security;
alter table public.ai_usage enable row level security;

create policy exercises_read on public.exercises
  for select to authenticated using (true);

create policy profiles_owner on public.profiles
  for all to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create policy programs_read on public.programs
  for select to authenticated using ((select auth.uid()) = user_id);

create policy program_workouts_read on public.program_workouts
  for select to authenticated using (
    exists (
      select 1 from public.programs p
      where p.id = program_workouts.program_id and p.user_id = (select auth.uid())
    )
  );

create policy program_workout_exercises_read on public.program_workout_exercises
  for select to authenticated using (
    exists (
      select 1
      from public.program_workouts w
      join public.programs p on p.id = w.program_id
      where w.id = program_workout_exercises.program_workout_id and p.user_id = (select auth.uid())
    )
  );

create policy program_week_overrides_read on public.program_week_overrides
  for select to authenticated using (
    exists (
      select 1
      from public.program_workout_exercises e
      join public.program_workouts w on w.id = e.program_workout_id
      join public.programs p on p.id = w.program_id
      where e.id = program_week_overrides.program_workout_exercise_id
        and p.user_id = (select auth.uid())
    )
  );

create policy program_schedule_read on public.program_schedule
  for select to authenticated using (
    exists (
      select 1 from public.programs p
      where p.id = program_schedule.program_id and p.user_id = (select auth.uid())
    )
  );

create policy program_schedule_overrides_read on public.program_schedule_overrides
  for select to authenticated using (
    exists (
      select 1 from public.programs p
      where p.id = program_schedule_overrides.program_id and p.user_id = (select auth.uid())
    )
  );

create policy program_assessments_read on public.program_assessments
  for select to authenticated using (
    exists (
      select 1 from public.programs p
      where p.id = program_assessments.program_id and p.user_id = (select auth.uid())
    )
  );

create policy program_assessment_items_read on public.program_assessment_items
  for select to authenticated using (
    exists (
      select 1 from public.programs p
      where p.id = program_assessment_items.program_id and p.user_id = (select auth.uid())
    )
  );

create policy habits_read on public.habits
  for select to authenticated using (
    exists (
      select 1 from public.programs p
      where p.id = habits.program_id and p.user_id = (select auth.uid())
    )
  );

create policy sessions_owner on public.sessions
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy session_exercises_owner on public.session_exercises
  for all to authenticated
  using (
    exists (
      select 1 from public.sessions s
      where s.id = session_exercises.session_id and s.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.sessions s
      where s.id = session_exercises.session_id and s.user_id = (select auth.uid())
    )
  );

create policy set_logs_owner on public.set_logs
  for all to authenticated
  using (
    exists (
      select 1
      from public.session_exercises e
      join public.sessions s on s.id = e.session_id
      where e.id = set_logs.session_exercise_id and s.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.session_exercises e
      join public.sessions s on s.id = e.session_id
      where e.id = set_logs.session_exercise_id and s.user_id = (select auth.uid())
    )
  );

create policy assessment_results_owner on public.assessment_results
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy habit_logs_owner on public.habit_logs
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy body_metrics_owner on public.body_metrics
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy issues_owner on public.issues
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy phase_notes_owner on public.phase_notes
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy day_changes_owner on public.day_changes
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- The app writes its own messages; the coach function writes the answers with the
-- service role.
create policy coach_messages_read on public.coach_messages
  for select to authenticated using ((select auth.uid()) = user_id);

create policy coach_messages_write on public.coach_messages
  for insert to authenticated
  with check ((select auth.uid()) = user_id and role = 'user');

create policy coach_state_read on public.coach_state
  for select to authenticated using ((select auth.uid()) = user_id);

create policy phase_reports_read on public.phase_reports
  for select to authenticated using ((select auth.uid()) = user_id);

-- Only my own comments on the report are mine to change.
create policy phase_reports_comment on public.phase_reports
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy phase_reviews_read on public.phase_reviews
  for select to authenticated using ((select auth.uid()) = user_id);

create policy ai_usage_read on public.ai_usage
  for select to authenticated using ((select auth.uid()) = user_id);
