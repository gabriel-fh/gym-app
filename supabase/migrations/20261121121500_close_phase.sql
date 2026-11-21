-- Closing a phase writes its report and ends it in one step. The report is computed in
-- the app and stored as it was: a verdict that recalculated later would not be a verdict.

create or replace function public.close_phase(program_id uuid, report jsonb, comments text)
returns public.phase_reports
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_status public.program_status;
  v_row public.phase_reports;
begin
  select p.user_id, p.status into v_owner, v_status
  from public.programs p
  where p.id = close_phase.program_id;

  if v_owner is null or v_owner <> (select auth.uid()) then
    raise exception 'program not found';
  end if;

  if v_status not in ('scheduled', 'active') then
    raise exception 'phase is not open';
  end if;

  insert into public.phase_reports as r (user_id, program_id, report, user_comments)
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

revoke all on function public.close_phase(uuid, jsonb, text) from public;
revoke all on function public.close_phase(uuid, jsonb, text) from anon;
grant execute on function public.close_phase(uuid, jsonb, text) to authenticated;
