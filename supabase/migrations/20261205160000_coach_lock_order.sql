-- Every path that writes a question or its answer locks the conversation first and the
-- question after, the order a conversation's delete takes them in (its row, then the
-- messages it cascades to), so the two never wait on each other in a circle.
create or replace function public.coach_store_reply(p_question uuid, p_attempt uuid, p_id uuid, p_content text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_thread uuid;
begin
  select thread_id into v_thread
  from public.coach_messages
  where id = p_question and attempt = p_attempt and role = 'user';

  if not found then
    return false;
  end if;

  perform 1 from public.coach_threads where id = v_thread for update;

  if not found then
    return false;
  end if;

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

-- Takes a question back only while this attempt holds it and nothing answered it. When
-- it is unclear whether an answer was stored (the reply to a store was lost), this is
-- what runs: a stored answer keeps its question, and a repeat of the send gets it.
create function public.coach_take_back(p_question uuid, p_attempt uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_thread uuid;
begin
  select thread_id into v_thread
  from public.coach_messages
  where id = p_question and attempt = p_attempt and role = 'user';

  if not found then
    return false;
  end if;

  perform 1 from public.coach_threads where id = v_thread for update;

  perform 1 from public.coach_messages
  where id = p_question and attempt = p_attempt and role = 'user'
  for update;

  if not found then
    return false;
  end if;

  if exists (select 1 from public.coach_messages where reply_to = p_question) then
    return false;
  end if;

  delete from public.coach_messages where id = p_question and attempt = p_attempt;
  return true;
end;
$$;

revoke execute on function public.coach_store_reply(uuid, uuid, uuid, text) from public, anon, authenticated;
revoke execute on function public.coach_take_back(uuid, uuid) from public, anon, authenticated;
grant execute on function public.coach_store_reply(uuid, uuid, uuid, text) to service_role;
grant execute on function public.coach_take_back(uuid, uuid) to service_role;
