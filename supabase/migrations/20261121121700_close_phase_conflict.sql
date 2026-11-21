-- Inside the upsert, "program_id" named both a parameter and a column, and the conflict
-- target could not tell them apart. The body now reads bare names as columns, and the
-- parameters are reached through the function's own name.

create or replace function public.close_phase(program_id uuid, report jsonb, comments text)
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
  select p.user_id, p.status into v_owner, v_status
  from public.programs p
  where p.id = close_phase.program_id;

  if v_owner is null or v_owner <> (select auth.uid()) then
    raise exception 'program not found';
  end if;

  if v_status not in ('scheduled', 'active') then
    raise exception 'phase is not open';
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

revoke all on function public.close_phase(uuid, jsonb, text) from public;
revoke all on function public.close_phase(uuid, jsonb, text) from anon;
grant execute on function public.close_phase(uuid, jsonb, text) to authenticated;
