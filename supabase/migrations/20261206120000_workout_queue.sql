-- The workouts of a phase as a queue: a missed one is offered on the next workout day
-- instead of being lost. Nothing moves in the database when a day turns; the app works
-- the queue out from the plan, the finished sessions and the skips.

-- The occurrence a session was started for, named by the date the plan put it on. Null
-- for sessions from before the queue, which are matched to the oldest open occurrence
-- of their workout.
alter table public.sessions add column occurrence_date date;

-- The first day the queue holds for a phase. Phases already in force start it today, so
-- turning it on lands no debt from the weeks before; a phase made later holds it from its
-- first day (null).
alter table public.programs add column queue_from date;

update public.programs
set queue_from = greatest(starts_on, (now() at time zone 'America/Sao_Paulo')::date)
where status in ('scheduled', 'active');

-- A workout skipped on purpose is a day change of the date it was planned for, one per
-- day and account, written by that natural key so two phones skipping the same one land
-- on the same row. Undoing a skip marks it instead of deleting it, so the undo syncs too.
alter table public.day_changes alter column id set default gen_random_uuid();
alter table public.day_changes add column cancelled_at timestamptz;

-- Closing a phase checks the data it was written from; a skip changes what is owed, so it
-- is part of that data too.
create or replace function public.phase_data_version(program_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_owner uuid;
  v_starts date;
  v_ends date;
  v_version text;
begin
  select p.user_id, p.starts_on, p.ends_on into v_owner, v_starts, v_ends
  from public.programs p
  where p.id = phase_data_version.program_id;

  if v_owner is null or v_owner <> (select auth.uid()) then
    raise exception 'program not found';
  end if;

  -- Every row by its id and last write, not a count and the newest stamp: a write that
  -- commits late carries the clock of when its transaction began, and could sit under a
  -- newer stamp without moving the maximum.
  select md5(concat_ws('|',
    (select coalesce(string_agg(s.id::text || '@' || s.updated_at::text, ',' order by s.id), '')
       from public.sessions s
      where s.program_id = phase_data_version.program_id),
    (select coalesce(string_agg(e.id::text || '@' || e.updated_at::text, ',' order by e.id), '')
       from public.session_exercises e
       join public.sessions s on s.id = e.session_id
      where s.program_id = phase_data_version.program_id),
    (select coalesce(string_agg(l.id::text || '@' || l.updated_at::text, ',' order by l.id), '')
       from public.set_logs l
       join public.session_exercises e on e.id = l.session_exercise_id
       join public.sessions s on s.id = e.session_id
      where s.program_id = phase_data_version.program_id),
    (select coalesce(string_agg(r.id::text || '@' || r.updated_at::text, ',' order by r.id), '')
       from public.assessment_results r
      where r.program_id = phase_data_version.program_id),
    (select coalesce(string_agg(b.id::text || '@' || b.updated_at::text, ',' order by b.id), '')
       from public.body_metrics b
      where b.user_id = v_owner and b.local_date between v_starts and v_ends),
    (select coalesce(string_agg(i.id::text || '@' || i.updated_at::text, ',' order by i.id), '')
       from public.issues i
      where i.user_id = v_owner and i.local_date between v_starts and v_ends),
    (select coalesce(string_agg(w.id::text || '@' || w.weekday::text || w.kind::text || coalesce(w.program_workout_id::text, ''), ',' order by w.id), '')
       from public.program_schedule w
      where w.program_id = phase_data_version.program_id),
    (select coalesce(string_agg(o.id::text || '@' || o.updated_at::text, ',' order by o.id), '')
       from public.program_schedule_overrides o
      where o.program_id = phase_data_version.program_id),
    (select coalesce(string_agg(d.id::text || '@' || d.updated_at::text, ',' order by d.id), '')
       from public.day_changes d
      where d.program_id = phase_data_version.program_id)
  )) into v_version;

  return v_version;
end;
$$;
