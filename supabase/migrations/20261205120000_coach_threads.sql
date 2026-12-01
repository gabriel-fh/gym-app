-- The coach talks in conversations, the way a chat app keeps them: each has its own
-- turns, while the training context and the spending ceiling stay the account's.
create table public.coach_threads (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  -- The conversation every message from before conversations existed went into, and
  -- where an app that does not name a conversation keeps writing. One per account.
  legacy boolean not null default false,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- The target of the messages' owner-checked reference below.
  unique (id, user_id)
);

create index coach_threads_user_activity_idx
  on public.coach_threads (user_id, last_message_at desc);

create unique index coach_threads_one_legacy_idx
  on public.coach_threads (user_id) where legacy;

create trigger coach_threads_set_updated_at
  before update on public.coach_threads
  for each row execute function public.set_updated_at();

alter table public.coach_messages add column thread_id uuid;

-- The history so far becomes one conversation per account.
insert into public.coach_threads (id, user_id, title, legacy, last_message_at, created_at)
select gen_random_uuid(), user_id, 'Conversa anterior', true, max(created_at), min(created_at)
from public.coach_messages
group by user_id;

update public.coach_messages m
set thread_id = t.id
from public.coach_threads t
where t.user_id = m.user_id and t.legacy and m.thread_id is null;

alter table public.coach_messages alter column thread_id set not null;

-- A message can only sit in a conversation of its own account, and goes with it.
alter table public.coach_messages
  add constraint coach_messages_thread_owner_fkey
  foreign key (thread_id, user_id)
  references public.coach_threads (id, user_id)
  on delete cascade;

create index coach_messages_thread_created_idx
  on public.coach_messages (thread_id, created_at desc);

-- A message that names no conversation (sent by an app or a function from before them)
-- goes to the account's legacy one, made the first time it is needed.
create function public.coach_messages_default_thread()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.thread_id is null then
    select id into new.thread_id
    from public.coach_threads
    where user_id = new.user_id and legacy;

    if new.thread_id is null then
      insert into public.coach_threads (id, user_id, title, legacy)
      values (gen_random_uuid(), new.user_id, 'Conversa anterior', true)
      on conflict (user_id) where legacy do nothing;

      select id into new.thread_id
      from public.coach_threads
      where user_id = new.user_id and legacy;
    end if;
  end if;

  return new;
end;
$$;

create trigger coach_messages_default_thread
  before insert on public.coach_messages
  for each row execute function public.coach_messages_default_thread();

-- The list of conversations is ordered by the last word said in each.
create function public.coach_threads_touch()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.coach_threads
  set last_message_at = greatest(last_message_at, new.created_at)
  where id = new.thread_id;

  return new;
end;
$$;

create trigger coach_messages_touch_thread
  after insert on public.coach_messages
  for each row execute function public.coach_threads_touch();

revoke execute on function public.coach_messages_default_thread() from public, anon, authenticated;
revoke execute on function public.coach_threads_touch() from public, anon, authenticated;

alter table public.coach_threads enable row level security;

create policy coach_threads_read on public.coach_threads
  for select to authenticated using ((select auth.uid()) = user_id);

create policy coach_threads_write on public.coach_threads
  for insert to authenticated with check ((select auth.uid()) = user_id);

create policy coach_threads_rename on public.coach_threads
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy coach_threads_delete on public.coach_threads
  for delete to authenticated using ((select auth.uid()) = user_id);
