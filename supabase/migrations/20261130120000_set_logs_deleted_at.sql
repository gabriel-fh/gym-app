-- Undo marks a set as deleted instead of leaving it behind, so a set taken back stays
-- out of the calendar, progress, the phase report and the coach.
--
-- Phase one of two. This adds the column, the guard and the index that only counts
-- live sets; the app starts writing marks in a later update, once every reader that
-- ships with it filters them. Until then nothing writes deleted_at and every row is
-- live, so the index below holds exactly what the old constraint held.

alter table public.set_logs add column deleted_at timestamptz;

comment on column public.set_logs.deleted_at is
  'When the set was undone. Null for a live set. Once set it is never cleared.';

-- A mark is final. An older client, or a batch where some payloads lack the column,
-- sends the row back with deleted_at null; that must not bring an undone set back.
create function public.keep_set_logs_deleted()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.deleted_at is not null then
    new.deleted_at := old.deleted_at;
  end if;
  return new;
end;
$$;

revoke all on function public.keep_set_logs_deleted() from public, anon, authenticated;

create trigger set_logs_keep_deleted
  before update on public.set_logs
  for each row execute function public.keep_set_logs_deleted();

-- One live set per position. An undone set gives its position up, so the set logged
-- in its place can take it. NULL sides still count as distinct here, as they did in
-- the constraint this replaces; phase two tightens that once undo writes marks.
create unique index set_logs_live_position_key
  on public.set_logs (session_exercise_id, set_number, side)
  where deleted_at is null;

alter table public.set_logs drop constraint set_logs_session_exercise_id_set_number_side_key;
