-- The app cannot write to the program tables, so the two things it is allowed to
-- change go through functions that check the owner and the transition.

create or replace function public.set_program_status(program_id uuid, next_status public.program_status)
returns public.programs
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_current public.program_status;
  v_owner uuid;
  v_row public.programs;
begin
  select p.status, p.user_id into v_current, v_owner
  from public.programs p
  where p.id = set_program_status.program_id;

  if v_owner is null then
    raise exception 'program not found';
  end if;

  if v_owner <> (select auth.uid()) then
    raise exception 'program not found';
  end if;

  if v_current = next_status then
    select * into v_row from public.programs p where p.id = set_program_status.program_id;
    return v_row;
  end if;

  -- A phase moves forward one step at a time, and anything can be archived.
  if not (
    (v_current = 'proposed' and next_status in ('scheduled', 'archived'))
    or (v_current = 'scheduled' and next_status in ('active', 'archived'))
    or (v_current = 'active' and next_status in ('completed', 'archived'))
    or (v_current = 'completed' and next_status = 'archived')
  ) then
    raise exception 'cannot move a phase from % to %', v_current, next_status;
  end if;

  update public.programs p
  set status = next_status,
      accepted_at = case
        when next_status = 'scheduled' and p.accepted_at is null then now()
        else p.accepted_at
      end
  where p.id = set_program_status.program_id
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.set_program_status(uuid, public.program_status) from public;
revoke all on function public.set_program_status(uuid, public.program_status) from anon;
grant execute on function public.set_program_status(uuid, public.program_status) to authenticated;

-- Repeating or skipping a week shifts the phase without rewriting its rows.
create or replace function public.set_program_week_offset(program_id uuid, next_offset integer)
returns public.programs
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_weeks integer;
  v_row public.programs;
begin
  select p.user_id, p.weeks into v_owner, v_weeks
  from public.programs p
  where p.id = set_program_week_offset.program_id;

  if v_owner is null or v_owner <> (select auth.uid()) then
    raise exception 'program not found';
  end if;

  if next_offset < 0 or next_offset >= v_weeks then
    raise exception 'week offset % is outside the % weeks of the phase', next_offset, v_weeks;
  end if;

  update public.programs p
  set week_offset = next_offset
  where p.id = set_program_week_offset.program_id
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.set_program_week_offset(uuid, integer) from public;
revoke all on function public.set_program_week_offset(uuid, integer) from anon;
grant execute on function public.set_program_week_offset(uuid, integer) to authenticated;
