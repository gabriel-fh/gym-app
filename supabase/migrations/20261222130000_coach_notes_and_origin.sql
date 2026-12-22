-- What the coach keeps of an answer for the rest of the conversation, in a line, and who
-- answered: { provider, model, from?: { provider, model, reason } }. Both are null on
-- answers from before this.
alter table public.coach_messages
  add column note text,
  add column ai jsonb;

-- The same store as before, with the note and the origin. Conversation first, question after:
-- the order a conversation's delete takes them in.
create function public.coach_store_reply(
  p_question uuid,
  p_attempt uuid,
  p_id uuid,
  p_content text,
  p_note text,
  p_ai jsonb
)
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

  insert into public.coach_messages (id, user_id, role, content, thread_id, reply_to, note, ai)
  values (p_id, v_user, 'assistant', p_content, v_thread, p_question, p_note, p_ai)
  on conflict do nothing;

  return found;
end;
$$;

-- Kept for the function already deployed, which goes on answering until the new one is up.
create or replace function public.coach_store_reply(p_question uuid, p_attempt uuid, p_id uuid, p_content text)
returns boolean
language sql
security definer
set search_path = ''
as $$
  select public.coach_store_reply(p_question, p_attempt, p_id, p_content, null, null);
$$;

revoke execute on function public.coach_store_reply(uuid, uuid, uuid, text, text, jsonb) from public, anon, authenticated;
revoke execute on function public.coach_store_reply(uuid, uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.coach_store_reply(uuid, uuid, uuid, text, text, jsonb) to service_role;
grant execute on function public.coach_store_reply(uuid, uuid, uuid, text) to service_role;
