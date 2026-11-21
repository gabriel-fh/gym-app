-- Repeating a week means next calendar week runs the same prescription again, which is
-- a shift backwards. The original range only allowed skipping ahead.

alter table public.programs drop constraint programs_week_offset_range;

alter table public.programs
  add constraint programs_week_offset_range check (week_offset between -51 and 51);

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

  -- The offset can push the phase forward to its last week or hold it back to its
  -- first, and never further: outside that the week in force would not exist.
  if next_offset <= -v_weeks or next_offset >= v_weeks then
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
