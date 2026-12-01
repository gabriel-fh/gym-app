-- Guards for the workout queue.

-- A skip changes what a phase owes, so a closing holds the skips still too, the same way
-- it holds the sessions: the version it checks is the data it closes on.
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
    public.program_schedule, public.program_schedule_overrides, public.day_changes
    in share mode;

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

-- A skip names one occurrence, which is the phase and the date it was planned for, so two
-- phases that share a date never write over each other's skip.
alter table public.day_changes drop constraint day_changes_user_id_local_date_key;
alter table public.day_changes
  add constraint day_changes_occurrence_key unique nulls not distinct (user_id, program_id, local_date);

-- When the decision was made on the phone. Between two phones, the later decision stands,
-- whichever reaches the server last: an undo sent late from a phone that was offline does
-- not bring back a workout skipped after it.
alter table public.day_changes add column decided_at timestamptz;

create function public.day_changes_keep_later()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.decided_at is not null
     and (new.decided_at is null or new.decided_at < old.decided_at) then
    return null;
  end if;
  return new;
end;
$$;

create trigger day_changes_keep_later
  before update on public.day_changes
  for each row execute function public.day_changes_keep_later();

-- A row may point only at a phase of its own account, and a session only at an occurrence
-- of that phase that is not later than the day it was done. Older rows with no occurrence
-- stay valid.
create function public.check_phase_reference()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_starts date;
  v_ends date;
  v_occurrence date;
begin
  -- A record has only its own table's fields, so the session's are read only for a session.
  if tg_table_name = 'sessions' then
    v_occurrence := new.occurrence_date;
  else
    v_occurrence := new.local_date;
  end if;

  if new.program_id is null then
    if tg_table_name = 'sessions' and v_occurrence is not null then
      raise exception 'an occurrence needs its phase' using errcode = '23514';
    end if;
    return new;
  end if;

  select p.user_id, p.starts_on, p.ends_on into v_owner, v_starts, v_ends
  from public.programs p
  where p.id = new.program_id;

  if v_owner is null or v_owner <> new.user_id then
    raise exception 'phase not found' using errcode = '23503';
  end if;

  if v_occurrence is not null and (v_occurrence < v_starts or v_occurrence > v_ends) then
    raise exception 'occurrence outside its phase' using errcode = '23514';
  end if;

  if tg_table_name = 'sessions' and v_occurrence is not null and v_occurrence > new.local_date then
    raise exception 'occurrence after the session' using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger sessions_check_phase_reference
  before insert or update of program_id, occurrence_date, local_date, user_id on public.sessions
  for each row execute function public.check_phase_reference();

create trigger day_changes_check_phase_reference
  before insert or update of program_id, local_date, user_id on public.day_changes
  for each row execute function public.check_phase_reference();

revoke execute on function public.day_changes_keep_later() from public, anon, authenticated;
revoke execute on function public.check_phase_reference() from public, anon, authenticated;
