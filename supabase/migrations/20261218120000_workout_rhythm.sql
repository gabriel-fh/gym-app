-- The workout stops being tied to the weekday. The sequence of a phase is the order of its
-- workouts (program_workouts.position, which already holds it) and the day off is counted
-- in days in a row of training, not in places of a list. docs/program-contract.md is the
-- manual of the format that writes these two numbers.

alter table public.programs
  -- Days in a row of training before a day off. Null: the rule by how many workouts the
  -- phase has, three or fewer train three days, four or more train the whole list.
  add column workouts_in_a_row integer,
  -- Days off after them. Null: one day for three workouts or fewer, two for four or more.
  add column rest_days integer,
  add constraint programs_workouts_in_a_row_range
    check (workouts_in_a_row is null or workouts_in_a_row between 1 and 14),
  add constraint programs_rest_days_range
    check (rest_days is null or rest_days between 1 and 7);

-- public.program_schedule is retired: nothing reads the weekly pattern any more. The table
-- is left standing with its rows, so a phase written before this can still be read back by
-- hand; dropping it is a decision of its own, taken when it is not wanted.

-- The importer writes the two numbers and no longer writes a weekday pattern.
create or replace function public.import_program(payload jsonb, target_user uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_program jsonb := payload -> 'program';
  v_program_id uuid;
  v_status public.program_status;
  v_source public.program_source;
  v_exercise jsonb;
  v_exercise_id uuid;
  v_workout jsonb;
  v_workout_id uuid;
  v_workout_exercise jsonb;
  v_pwe_id uuid;
  v_week record;
  v_week_body jsonb;
  v_entry jsonb;
  v_item jsonb;
  v_habit jsonb;
  v_assessment jsonb := payload -> 'assessment';
  v_slug text;
  v_ids jsonb := '{}'::jsonb;
  v_workout_ids jsonb := '{}'::jsonb;
  v_position integer;
begin
  if target_user is null then
    raise exception 'target_user is required';
  end if;

  if not exists (select 1 from auth.users u where u.id = target_user) then
    raise exception 'unknown user %', target_user;
  end if;

  if coalesce((payload ->> 'contract_version')::integer, 0) <> 2 then
    raise exception 'unsupported contract_version %', payload ->> 'contract_version';
  end if;

  if v_program is null then
    raise exception 'payload.program is required';
  end if;

  v_source := coalesce(v_program ->> 'source', 'chat')::public.program_source;
  -- A seed is a phase I already agreed to, so it skips the proposal step.
  v_status := case when v_source = 'seed' then 'scheduled' else 'proposed' end;

  insert into public.programs (
    user_id, phase_number, name, goal, goals, coach_notes,
    starts_on, ends_on, weeks, status, source, contract_version,
    workouts_in_a_row, rest_days, accepted_at
  )
  values (
    target_user,
    (v_program ->> 'phase_number')::integer,
    v_program ->> 'name',
    v_program ->> 'goal',
    coalesce(v_program -> 'goals', '{}'::jsonb),
    v_program ->> 'coach_notes',
    (v_program ->> 'starts_on')::date,
    (v_program ->> 'ends_on')::date,
    (v_program ->> 'weeks')::integer,
    v_status,
    v_source,
    2,
    (payload -> 'schedule' ->> 'workouts_in_a_row')::integer,
    (payload -> 'schedule' ->> 'rest_days')::integer,
    case when v_status = 'scheduled' then now() else null end
  )
  returning id into v_program_id;

  -- Exercises are shared across phases, so they are matched by slug and only
  -- gain information here: media filled in by the ingest script is never undone.
  for v_exercise in select * from jsonb_array_elements(coalesce(payload -> 'exercises', '[]'::jsonb))
  loop
    v_slug := v_exercise ->> 'slug';
    if v_slug is null then
      raise exception 'every exercise needs a slug';
    end if;

    insert into public.exercises (
      slug, name, description, cues, muscle_group, equipment, tracking, per_side,
      video_url, video_kind, media_ref, media_match
    )
    values (
      v_slug,
      v_exercise ->> 'name',
      v_exercise ->> 'description',
      coalesce(
        (select array_agg(t.value) from jsonb_array_elements_text(coalesce(v_exercise -> 'cues', '[]'::jsonb)) as t(value)),
        '{}'::text[]
      ),
      v_exercise ->> 'muscle_group',
      coalesce(
        (select array_agg(t.value) from jsonb_array_elements_text(coalesce(v_exercise -> 'equipment', '[]'::jsonb)) as t(value)),
        '{}'::text[]
      ),
      coalesce(v_exercise ->> 'tracking', 'reps')::public.exercise_tracking,
      coalesce((v_exercise ->> 'per_side')::boolean, false),
      v_exercise ->> 'video_url',
      nullif(v_exercise ->> 'video_kind', '')::public.video_kind,
      v_exercise ->> 'media_ref',
      nullif(v_exercise ->> 'media_match', '')::public.media_match
    )
    on conflict (slug) do update set
      name = excluded.name,
      description = coalesce(excluded.description, public.exercises.description),
      cues = case when excluded.cues = '{}'::text[] then public.exercises.cues else excluded.cues end,
      muscle_group = coalesce(excluded.muscle_group, public.exercises.muscle_group),
      equipment = case when excluded.equipment = '{}'::text[] then public.exercises.equipment else excluded.equipment end,
      tracking = excluded.tracking,
      per_side = excluded.per_side,
      video_url = coalesce(excluded.video_url, public.exercises.video_url),
      video_kind = coalesce(excluded.video_kind, public.exercises.video_kind),
      media_ref = coalesce(excluded.media_ref, public.exercises.media_ref),
      media_match = coalesce(excluded.media_match, public.exercises.media_match)
    returning id into v_exercise_id;

    v_ids := v_ids || jsonb_build_object(v_slug, v_exercise_id);
  end loop;

  for v_workout, v_position in
    select value, ordinality
    from jsonb_array_elements(coalesce(payload -> 'workouts', '[]'::jsonb)) with ordinality as t(value, ordinality)
  loop
    insert into public.program_workouts (
      program_id, code, name, focus, estimated_minutes, warmup, position
    )
    values (
      v_program_id,
      v_workout ->> 'code',
      v_workout ->> 'name',
      coalesce(
        (select array_agg(t.value) from jsonb_array_elements_text(coalesce(v_workout -> 'focus', '[]'::jsonb)) as t(value)),
        '{}'::text[]
      ),
      (v_workout ->> 'estimated_minutes')::integer,
      coalesce(v_workout -> 'warmup', '[]'::jsonb),
      v_position
    )
    returning id into v_workout_id;

    v_workout_ids := v_workout_ids || jsonb_build_object(v_workout ->> 'code', v_workout_id);

    for v_workout_exercise, v_position in
      select value, ordinality
      from jsonb_array_elements(coalesce(v_workout -> 'exercises', '[]'::jsonb)) with ordinality as t(value, ordinality)
    loop
      v_slug := v_workout_exercise ->> 'exercise';
      if v_ids ->> v_slug is null then
        raise exception 'workout % references unknown exercise %', v_workout ->> 'code', v_slug;
      end if;

      insert into public.program_workout_exercises (
        program_workout_id, exercise_id, position, sets,
        reps_min, reps_max, seconds_min, seconds_max,
        rest_seconds, rir_target, tempo, notes
      )
      values (
        v_workout_id,
        (v_ids ->> v_slug)::uuid,
        v_position,
        (v_workout_exercise ->> 'sets')::integer,
        (v_workout_exercise -> 'reps' ->> 0)::integer,
        (v_workout_exercise -> 'reps' ->> 1)::integer,
        (v_workout_exercise -> 'seconds' ->> 0)::integer,
        (v_workout_exercise -> 'seconds' ->> 1)::integer,
        (v_workout_exercise ->> 'rest_seconds')::integer,
        (v_workout_exercise ->> 'rir_target')::integer,
        v_workout_exercise ->> 'tempo',
        v_workout_exercise ->> 'notes'
      )
      returning id into v_pwe_id;

      for v_week in
        select key::integer as week_number, value as body
        from jsonb_each(coalesce(v_workout_exercise -> 'weeks', '{}'::jsonb))
      loop
        v_week_body := v_week.body;

        if v_week.week_number > (v_program ->> 'weeks')::integer then
          raise exception 'week % is beyond the % weeks of the phase', v_week.week_number, v_program ->> 'weeks';
        end if;

        insert into public.program_week_overrides (
          program_workout_exercise_id, week_number, sets,
          reps_min, reps_max, seconds_min, seconds_max,
          rest_seconds, rir_target, tempo, notes, label
        )
        values (
          v_pwe_id,
          v_week.week_number,
          (v_week_body ->> 'sets')::integer,
          (v_week_body -> 'reps' ->> 0)::integer,
          (v_week_body -> 'reps' ->> 1)::integer,
          (v_week_body -> 'seconds' ->> 0)::integer,
          (v_week_body -> 'seconds' ->> 1)::integer,
          (v_week_body ->> 'rest_seconds')::integer,
          (v_week_body ->> 'rir_target')::integer,
          v_week_body ->> 'tempo',
          v_week_body ->> 'notes',
          v_week_body ->> 'label'
        );
      end loop;
    end loop;
  end loop;

  for v_entry in
    select value from jsonb_array_elements(coalesce(payload -> 'schedule' -> 'overrides', '[]'::jsonb))
  loop
    if (v_entry ->> 'kind') = 'workout' and v_workout_ids ->> (v_entry ->> 'workout') is null then
      raise exception 'schedule override references unknown workout %', v_entry ->> 'workout';
    end if;

    insert into public.program_schedule_overrides (
      program_id, on_date, kind, program_workout_id, assessment, title, notes
    )
    values (
      v_program_id,
      (v_entry ->> 'date')::date,
      (v_entry ->> 'kind')::public.day_kind,
      (v_workout_ids ->> (v_entry ->> 'workout'))::uuid,
      nullif(v_entry ->> 'assessment', '')::public.assessment_kind,
      v_entry ->> 'title',
      v_entry ->> 'notes'
    );
  end loop;

  if v_assessment is not null then
    for v_entry in select * from jsonb_array_elements(jsonb_build_array('initial', 'final'))
    loop
      if v_assessment -> (v_entry #>> '{}') is not null then
        insert into public.program_assessments (program_id, kind, due_on, notes, rules)
        values (
          v_program_id,
          (v_entry #>> '{}')::public.assessment_kind,
          ((v_assessment -> (v_entry #>> '{}')) ->> 'due_on')::date,
          (v_assessment -> (v_entry #>> '{}')) ->> 'notes',
          v_assessment ->> 'rules'
        );
      end if;
    end loop;

    for v_item, v_position in
      select value, ordinality
      from jsonb_array_elements(coalesce(v_assessment -> 'items', '[]'::jsonb)) with ordinality as t(value, ordinality)
    loop
      v_slug := v_item ->> 'exercise';
      if v_slug is not null and v_ids ->> v_slug is null then
        raise exception 'assessment item % references unknown exercise %', v_item ->> 'key', v_slug;
      end if;

      insert into public.program_assessment_items (
        program_id, key, label, unit, exercise_id, rest_after_seconds, position
      )
      values (
        v_program_id,
        v_item ->> 'key',
        v_item ->> 'label',
        v_item ->> 'unit',
        (v_ids ->> v_slug)::uuid,
        (v_item ->> 'rest_after_seconds')::integer,
        v_position
      );
    end loop;
  end if;

  for v_habit, v_position in
    select value, ordinality
    from jsonb_array_elements(coalesce(payload -> 'habits', '[]'::jsonb)) with ordinality as t(value, ordinality)
  loop
    insert into public.habits (
      program_id, name, description, times_per_day_min, times_per_day_max,
      minutes, video_url, video_kind, position
    )
    values (
      v_program_id,
      v_habit ->> 'name',
      v_habit ->> 'description',
      coalesce((v_habit -> 'times_per_day' ->> 0)::integer, 1),
      coalesce((v_habit -> 'times_per_day' ->> 1)::integer, (v_habit -> 'times_per_day' ->> 0)::integer, 1),
      (v_habit ->> 'minutes')::integer,
      v_habit ->> 'video_url',
      nullif(v_habit ->> 'video_kind', '')::public.video_kind,
      v_position
    );
  end loop;

  return v_program_id;
end;
$$;

revoke all on function public.import_program(jsonb, uuid) from public;
revoke all on function public.import_program(jsonb, uuid) from anon;
revoke all on function public.import_program(jsonb, uuid) from authenticated;
grant execute on function public.import_program(jsonb, uuid) to service_role;
