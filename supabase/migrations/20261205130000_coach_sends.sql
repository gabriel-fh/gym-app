-- A conversation shows in the list only once something was said in it: one made for a
-- question that was then refused stays out of sight instead of being deleted, which could
-- take with it the turns of a second send that found it meanwhile.
alter table public.coach_threads
  alter column last_message_at drop not null,
  alter column last_message_at drop default;

update public.coach_threads t
set last_message_at = null
where not exists (select 1 from public.coach_messages m where m.thread_id = t.id);

-- An answer names the question it answers. The question's id is the app's send id, so a
-- repeated send finds the answer already paid for instead of asking again.
alter table public.coach_messages
  add column reply_to uuid references public.coach_messages (id) on delete cascade;

alter table public.coach_messages
  add constraint coach_messages_reply_role_check
  check (reply_to is null or role = 'assistant');

create unique index coach_messages_reply_to_idx
  on public.coach_messages (reply_to)
  where reply_to is not null;

-- A question taken back (refused, or failed before an answer) leaves its conversation as
-- it was before it, out of the list again when it was the only one.
create function public.coach_threads_untouch()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.coach_threads t
  set last_message_at = (
    select max(m.created_at) from public.coach_messages m where m.thread_id = t.id
  )
  where t.id = old.thread_id;

  return old;
end;
$$;

create trigger coach_messages_untouch_thread
  after delete on public.coach_messages
  for each row execute function public.coach_threads_untouch();

revoke execute on function public.coach_threads_untouch() from public, anon, authenticated;
