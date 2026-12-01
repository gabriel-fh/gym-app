-- What a row of the queue may point at, checked only where the write changes it, so the
-- cascades that run when a phase is deleted pass through.

create or replace function public.check_phase_reference()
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
  v_workout_phase uuid;
  v_phase_changed boolean := true;
  v_date_changed boolean := true;
  v_workout_changed boolean := true;
begin
  -- A record has only its own table's fields, so each table's are read in its own branch.
  if tg_table_name = 'sessions' then
    v_occurrence := new.occurrence_date;
  else
    v_occurrence := new.local_date;
  end if;

  if tg_op = 'UPDATE' then
    v_phase_changed := new.program_id is distinct from old.program_id
      or new.user_id is distinct from old.user_id;
    v_date_changed := new.local_date is distinct from old.local_date;
    if tg_table_name = 'sessions' then
      v_date_changed := v_date_changed or new.occurrence_date is distinct from old.occurrence_date;
      v_workout_changed := new.program_workout_id is distinct from old.program_workout_id;
    end if;
  end if;

  if new.program_id is null then
    -- The phase is gone, deleted or never named: an occurrence of it means nothing.
    if tg_table_name = 'sessions' then
      new.occurrence_date := null;
    end if;
    return new;
  end if;

  if not (v_phase_changed or v_date_changed or v_workout_changed) then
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

  if tg_table_name = 'sessions' then
    if v_occurrence is not null and v_occurrence > new.local_date then
      raise exception 'occurrence after the session' using errcode = '23514';
    end if;

    if new.program_workout_id is not null then
      select w.program_id into v_workout_phase
      from public.program_workouts w
      where w.id = new.program_workout_id;

      if v_workout_phase is distinct from new.program_id then
        raise exception 'workout of another phase' using errcode = '23514';
      end if;
    end if;
  end if;

  return new;
end;
$$;

drop trigger sessions_check_phase_reference on public.sessions;
create trigger sessions_check_phase_reference
  before insert or update of program_id, program_workout_id, occurrence_date, local_date, user_id
  on public.sessions
  for each row execute function public.check_phase_reference();

-- A skip is of one phase's occurrence: it goes with the phase instead of lingering
-- unattached, where two of them on one date would collide.
alter table public.day_changes drop constraint day_changes_program_id_fkey;
alter table public.day_changes
  add constraint day_changes_program_id_fkey
  foreign key (program_id) references public.programs (id) on delete cascade;

revoke execute on function public.check_phase_reference() from public, anon, authenticated;
