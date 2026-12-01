-- The request that took a send owns it: taking back the question, or taking over one that
-- was abandoned, touches only the row of the attempt that holds it.
alter table public.coach_messages add column attempt uuid;

-- A deleted conversation stays deleted: a create that arrives late, for an id already
-- deleted, is refused instead of bringing it back. Only the id is kept, nothing of it.
create table public.coach_thread_tombstones (
  id uuid primary key,
  deleted_at timestamptz not null default now()
);

alter table public.coach_thread_tombstones enable row level security;

create function public.coach_threads_bury()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.coach_thread_tombstones (id) values (old.id) on conflict (id) do nothing;
  return old;
end;
$$;

create trigger coach_threads_bury
  after delete on public.coach_threads
  for each row execute function public.coach_threads_bury();

create function public.coach_threads_refuse_buried()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.coach_thread_tombstones where id = new.id) then
    raise exception 'coach thread % was deleted', new.id using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger coach_threads_refuse_buried
  before insert on public.coach_threads
  for each row execute function public.coach_threads_refuse_buried();

revoke execute on function public.coach_threads_bury() from public, anon, authenticated;
revoke execute on function public.coach_threads_refuse_buried() from public, anon, authenticated;
