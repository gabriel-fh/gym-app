-- Phase two of the undo migration (20261130120000). Undo now writes its mark, so an
-- undone set leaves the index on its own and the set logged in its place can take the
-- position. The index can therefore stop treating every NULL side as a different side:
-- two live sets of an exercise with no side at the same position are a duplicate, the
-- same as two left sides would be.
--
-- Nothing is deduplicated here. If two live sets already share a position the migration
-- stops and names how many, to be looked at by hand.

do $$
declare
  v_clashes integer;
begin
  select count(*) into v_clashes
  from (
    select 1
    from public.set_logs
    where deleted_at is null
    group by session_exercise_id, set_number, side
    having count(*) > 1
  ) clash;

  if v_clashes > 0 then
    raise exception '% positions hold more than one live set; resolve them before this migration', v_clashes;
  end if;
end;
$$;

create unique index set_logs_live_position_strict_key
  on public.set_logs (session_exercise_id, set_number, side) nulls not distinct
  where deleted_at is null;

drop index public.set_logs_live_position_key;

alter index public.set_logs_live_position_strict_key rename to set_logs_live_position_key;
