-- A weighing, a habit count and an assessment result are one row per natural key, and
-- two phones can write the same key while apart. The last upsert to arrive used to win,
-- whatever it had seen. Each of these rows now carries a version that only the server
-- moves, and a write says which version it was made on: one made on an older version
-- is a conflict, answered with what the server holds, never a silent overwrite.
--
-- `updated_at` stays as the time of the last change, for reading, not for ordering.

alter table public.body_metrics add column version bigint not null default 1;
alter table public.habit_logs add column version bigint not null default 1;
alter table public.assessment_results add column version bigint not null default 1;

-- Every change moves the version, an app from before this one included: its plain
-- upsert still lands, and the next conditional write sees it moved. A write that
-- changes nothing leaves the version where it was, so sending the same row twice is
-- not a change. The version a client sends is ignored either way.
create or replace function public.bump_version()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.version := 1;
    return new;
  end if;

  new.version := old.version;
  -- Runs before set_updated_at (triggers fire by name), so updated_at is still the
  -- old one here and only a real change differs.
  if new is distinct from old then
    new.version := old.version + 1;
  end if;

  return new;
end;
$$;

revoke all on function public.bump_version() from public;
revoke all on function public.bump_version() from anon;
revoke all on function public.bump_version() from authenticated;

create trigger body_metrics_bump_version
  before insert or update on public.body_metrics
  for each row execute function public.bump_version();

create trigger habit_logs_bump_version
  before insert or update on public.habit_logs
  for each row execute function public.bump_version();

create trigger assessment_results_bump_version
  before insert or update on public.assessment_results
  for each row execute function public.bump_version();

-- Writes rows of one of the three tables, each with the version it was made on, and
-- answers per row: applied (written, with the new version), duplicate (the server
-- already holds exactly this, so a retry after a lost answer lands here) or conflict
-- (the server moved on since, with what it holds now). `base` null means the phone
-- never saw a row for the key; `force` is the old behaviour, for writes queued before
-- versions existed. Runs as the caller, so row level security still decides whose
-- rows these are.
create or replace function public.sync_keyed(p_table text, p_rows jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_item jsonb;
  v_values jsonb;
  v_base bigint;
  v_force boolean;
  v_out jsonb := '[]'::jsonb;
  v_result jsonb;
  v_body public.body_metrics%rowtype;
  v_habit public.habit_logs%rowtype;
  v_result_row public.assessment_results%rowtype;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  if p_table not in ('body_metrics', 'habit_logs', 'assessment_results') then
    raise exception 'table not written by key: %', p_table using errcode = '22023';
  end if;

  for v_item in select value from jsonb_array_elements(p_rows) loop
    v_values := v_item -> 'values';
    v_base := (v_item ->> 'base')::bigint;
    v_force := coalesce((v_item ->> 'force')::boolean, false);

    if coalesce(v_values ->> 'user_id', v_uid::text) <> v_uid::text then
      raise exception 'row of another account' using errcode = '42501';
    end if;

    if p_table = 'body_metrics' then
      insert into public.body_metrics (user_id, local_date, weight_kg)
      values (v_uid, (v_values ->> 'local_date')::date, (v_values ->> 'weight_kg')::numeric)
      on conflict (user_id, local_date) do nothing
      returning * into v_body;

      if found then
        v_result := jsonb_build_object('status', 'applied', 'version', v_body.version);
      else
        select * into v_body
        from public.body_metrics b
        where b.user_id = v_uid and b.local_date = (v_values ->> 'local_date')::date
        for update;

        if v_body.weight_kg is not distinct from (v_values ->> 'weight_kg')::numeric then
          v_result := jsonb_build_object('status', 'duplicate', 'version', v_body.version);
        elsif v_force or v_body.version = v_base then
          update public.body_metrics b
          set weight_kg = (v_values ->> 'weight_kg')::numeric
          where b.id = v_body.id
          returning * into v_body;
          v_result := jsonb_build_object('status', 'applied', 'version', v_body.version);
        else
          v_result := jsonb_build_object(
            'status', 'conflict',
            'version', v_body.version,
            'server', jsonb_build_object('weight_kg', v_body.weight_kg)
          );
        end if;
      end if;

    elsif p_table = 'habit_logs' then
      insert into public.habit_logs (user_id, habit_id, local_date, count)
      values (
        v_uid,
        (v_values ->> 'habit_id')::uuid,
        (v_values ->> 'local_date')::date,
        (v_values ->> 'count')::integer
      )
      on conflict (user_id, habit_id, local_date) do nothing
      returning * into v_habit;

      if found then
        v_result := jsonb_build_object('status', 'applied', 'version', v_habit.version);
      else
        select * into v_habit
        from public.habit_logs h
        where h.user_id = v_uid
          and h.habit_id = (v_values ->> 'habit_id')::uuid
          and h.local_date = (v_values ->> 'local_date')::date
        for update;

        if v_habit.count = (v_values ->> 'count')::integer then
          v_result := jsonb_build_object('status', 'duplicate', 'version', v_habit.version);
        elsif v_force or v_habit.version = v_base then
          update public.habit_logs h
          set count = (v_values ->> 'count')::integer
          where h.id = v_habit.id
          returning * into v_habit;
          v_result := jsonb_build_object('status', 'applied', 'version', v_habit.version);
        else
          v_result := jsonb_build_object(
            'status', 'conflict',
            'version', v_habit.version,
            'server', jsonb_build_object('count', v_habit.count)
          );
        end if;
      end if;

    else
      insert into public.assessment_results (
        user_id, program_id, kind, item_key, unit, value, local_date
      )
      values (
        v_uid,
        (v_values ->> 'program_id')::uuid,
        (v_values ->> 'kind')::public.assessment_kind,
        v_values ->> 'item_key',
        v_values ->> 'unit',
        (v_values ->> 'value')::numeric,
        (v_values ->> 'local_date')::date
      )
      on conflict (user_id, program_id, kind, item_key) do nothing
      returning * into v_result_row;

      if found then
        v_result := jsonb_build_object('status', 'applied', 'version', v_result_row.version);
      else
        select * into v_result_row
        from public.assessment_results r
        where r.user_id = v_uid
          and r.program_id = (v_values ->> 'program_id')::uuid
          and r.kind = (v_values ->> 'kind')::public.assessment_kind
          and r.item_key = v_values ->> 'item_key'
        for update;

        if v_result_row.value is not distinct from (v_values ->> 'value')::numeric
          and v_result_row.unit = v_values ->> 'unit' then
          v_result := jsonb_build_object('status', 'duplicate', 'version', v_result_row.version);
        elsif v_force or v_result_row.version = v_base then
          update public.assessment_results r
          set
            value = (v_values ->> 'value')::numeric,
            unit = v_values ->> 'unit',
            local_date = (v_values ->> 'local_date')::date
          where r.id = v_result_row.id
          returning * into v_result_row;
          v_result := jsonb_build_object('status', 'applied', 'version', v_result_row.version);
        else
          v_result := jsonb_build_object(
            'status', 'conflict',
            'version', v_result_row.version,
            'server', jsonb_build_object('value', v_result_row.value, 'unit', v_result_row.unit)
          );
        end if;
      end if;
    end if;

    v_out := v_out || jsonb_build_array(v_result || jsonb_build_object('key', v_item -> 'key'));
  end loop;

  return v_out;
end;
$$;

revoke all on function public.sync_keyed(text, jsonb) from public;
revoke all on function public.sync_keyed(text, jsonb) from anon;
grant execute on function public.sync_keyed(text, jsonb) to authenticated;
