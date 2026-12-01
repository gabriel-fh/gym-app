-- Deleting a conversation and creating one with the same id take turns on a lock of that
-- id, so a create never checks for the tombstone while a delete is still writing it.
create function public.coach_threads_lock_id()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('coach_thread:' || coalesce(new.id, old.id)::text, 0));
  return coalesce(new, old);
end;
$$;

create trigger coach_threads_lock_delete
  before delete on public.coach_threads
  for each row execute function public.coach_threads_lock_id();

-- Runs before the tombstone check: triggers of one kind fire in name order.
create trigger coach_threads_lock_insert
  before insert on public.coach_threads
  for each row execute function public.coach_threads_lock_id();

-- Taking over an abandoned send, done in one place with the question row locked: it is
-- taken only while it is still old and still has no answer, read after the lock so an
-- answer stored meanwhile is seen.
create function public.coach_take_send(p_id uuid, p_user uuid, p_attempt uuid, p_after_seconds integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.coach_messages
  where id = p_id and user_id = p_user and role = 'user'
  for update;

  if not found then
    return false;
  end if;

  if exists (select 1 from public.coach_messages where reply_to = p_id) then
    return false;
  end if;

  update public.coach_messages
  set attempt = p_attempt, created_at = now()
  where id = p_id and created_at < now() - make_interval(secs => p_after_seconds);

  return found;
end;
$$;

-- An answer is stored only by the attempt that still holds its question, in the
-- question's own conversation, and once.
create function public.coach_store_reply(p_question uuid, p_attempt uuid, p_id uuid, p_content text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_thread uuid;
begin
  select user_id, thread_id into v_user, v_thread
  from public.coach_messages
  where id = p_question and attempt = p_attempt and role = 'user'
  for update;

  if not found then
    return false;
  end if;

  insert into public.coach_messages (id, user_id, role, content, thread_id, reply_to)
  values (p_id, v_user, 'assistant', p_content, v_thread, p_question)
  on conflict do nothing;

  return found;
end;
$$;

revoke execute on function public.coach_threads_lock_id() from public, anon, authenticated;
revoke execute on function public.coach_take_send(uuid, uuid, uuid, integer) from public, anon, authenticated;
revoke execute on function public.coach_store_reply(uuid, uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.coach_take_send(uuid, uuid, uuid, integer) to service_role;
grant execute on function public.coach_store_reply(uuid, uuid, uuid, text) to service_role;
