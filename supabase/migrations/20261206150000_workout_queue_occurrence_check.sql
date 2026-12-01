-- An occurrence is linked only to the workout the plan has there, and a workout only to a
-- phase of its own account, the session's phase gone included.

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
  v_workout_owner uuid;
  v_planned uuid;
  v_planned_kind public.day_kind;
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

      if v_workout_changed and new.program_workout_id is not null then
        select p.user_id into v_workout_owner
        from public.program_workouts w
        join public.programs p on p.id = w.program_id
        where w.id = new.program_workout_id;

        if v_workout_owner is distinct from new.user_id then
          raise exception 'workout not found' using errcode = '23503';
        end if;
      end if;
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

    -- An occurrence is taken by the workout the plan has on its date when the link is
    -- made. One that does not match is let go rather than refused, so a workout done
    -- offline while the plan changed still lands, read as one from before the queue. A
    -- link already made stands when the plan changes later, since it is not checked again.
    if v_occurrence is not null and (v_date_changed or v_workout_changed or v_phase_changed) then
      select o.kind, o.program_workout_id into v_planned_kind, v_planned
      from public.program_schedule_overrides o
      where o.program_id = new.program_id and o.on_date = v_occurrence;

      if not found then
        select s.kind, s.program_workout_id into v_planned_kind, v_planned
        from public.program_schedule s
        where s.program_id = new.program_id
          and s.weekday = extract(isodow from v_occurrence)::int;
      end if;

      if v_planned_kind is distinct from 'workout'
         or new.program_workout_id is null
         or v_planned is distinct from new.program_workout_id then
        new.occurrence_date := null;
      end if;
    end if;
  end if;

  return new;
end;
$$;

revoke execute on function public.check_phase_reference() from public, anon, authenticated;
