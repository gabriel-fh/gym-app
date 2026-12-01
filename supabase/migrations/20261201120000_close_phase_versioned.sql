-- The report is worked out on the phone from several reads, and the phase closes on the
-- server afterwards. A version of what the report reads, taken before the reads and
-- checked again under the lock that closes the phase, tells a report written from data
-- that has since changed apart from one that is still true. A closing whose answer was
-- lost is sent again, and the second one returns the report the first one stored.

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
      where o.program_id = phase_data_version.program_id)
  )) into v_version;

  return v_version;
end;
$$;

create or replace function public.close_phase(
  program_id uuid,
  report jsonb,
  comments text,
  data_version text
)
returns public.phase_reports
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_owner uuid;
  v_status public.program_status;
  v_row public.phase_reports;
begin
  -- What the report reads holds still until the phase is closed: SHARE waits for the
  -- writes already under way to commit and keeps new ones out until this commits, so the
  -- version checked below is the data the phase closes on. The tables come first and the
  -- phase row after, so a write that checks its key against the phase never waits on a
  -- closing that waits on it.
  lock table public.sessions, public.session_exercises, public.set_logs,
    public.assessment_results, public.body_metrics, public.issues,
    public.program_schedule, public.program_schedule_overrides in share mode;

  -- Two closings of one phase wait for each other here.
  select p.user_id, p.status into v_owner, v_status
  from public.programs p
  where p.id = close_phase.program_id
  for no key update;

  if v_owner is null or v_owner <> (select auth.uid()) then
    raise exception 'program not found';
  end if;

  if v_status = 'completed' then
    select * into v_row
    from public.phase_reports r
    where r.user_id = v_owner and r.program_id = close_phase.program_id;

    if found then
      return v_row;
    end if;
  end if;

  if v_status not in ('scheduled', 'active') then
    raise exception 'phase is not open';
  end if;

  if public.phase_data_version(close_phase.program_id) <> close_phase.data_version then
    raise exception 'phase data changed' using errcode = 'P0409';
  end if;

  insert into public.phase_reports (user_id, program_id, report, user_comments)
  values (v_owner, close_phase.program_id, close_phase.report, close_phase.comments)
  on conflict (user_id, program_id) do update
    set report = excluded.report,
        user_comments = excluded.user_comments
  returning * into v_row;

  update public.programs p
  set status = 'completed'
  where p.id = close_phase.program_id;

  return v_row;
end;
$$;

revoke all on function public.phase_data_version(uuid) from public;
revoke all on function public.phase_data_version(uuid) from anon;
grant execute on function public.phase_data_version(uuid) to authenticated;

revoke all on function public.close_phase(uuid, jsonb, text, text) from public;
revoke all on function public.close_phase(uuid, jsonb, text, text) from anon;
grant execute on function public.close_phase(uuid, jsonb, text, text) to authenticated;
