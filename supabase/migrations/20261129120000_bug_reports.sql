-- Bugs of the app itself, noted on the spot so they are not forgotten. Separate from
-- issues, which are about the workout (pain, equipment) and feed the phase report.
-- Nothing about health goes here: no session, no sets, no pain text.
--
-- The app reads its own rows and writes only through the three functions below: note,
-- edit the text, reopen. Closing a bug (fixed, not a bug) is done by whoever fixed it,
-- in SQL, so a phone resending an old edit can never undo a fix.
create type public.bug_status as enum ('open', 'fixed', 'not_a_bug');

create table public.bug_reports (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  text text not null,
  -- The route pattern the note was taken on, never a concrete URL with ids in it.
  route text not null,
  -- When it was noted on the phone, which may be days before it reached the server.
  captured_at timestamptz not null,
  status public.bug_status not null default 'open',
  -- Moves with every change of status, so a reopen can say which state it saw.
  status_changed_at timestamptz not null default now(),
  -- What fixed it and where it shipped, written with the status.
  fixed_note text,
  app_version text,
  runtime_version text,
  update_id text,
  channel text,
  device text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bug_reports_text_trimmed check (text = btrim(text)),
  constraint bug_reports_text_length check (char_length(text) between 1 and 2000),
  constraint bug_reports_route_length check (char_length(route) between 1 and 120),
  constraint bug_reports_fixed_note_length check (fixed_note is null or char_length(fixed_note) <= 200)
);

create index bug_reports_user_captured_idx
  on public.bug_reports (user_id, captured_at desc, id desc);

create trigger bug_reports_set_updated_at
  before update on public.bug_reports
  for each row execute function public.set_updated_at();

alter table public.bug_reports enable row level security;

create policy bug_reports_select on public.bug_reports
  for select to authenticated using ((select auth.uid()) = user_id);

revoke all on public.bug_reports from anon, authenticated;
grant select on public.bug_reports to authenticated;

-- Notes a bug. Sending the same id again returns the note already there, so a reply
-- lost on the way is retried safely and never doubles the note.
create function public.report_bug(
  p_id uuid,
  p_text text,
  p_route text,
  p_captured_at timestamptz,
  p_app_version text default null,
  p_runtime_version text default null,
  p_update_id text default null,
  p_channel text default null,
  p_device text default null
)
returns public.bug_reports
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  result public.bug_reports;
begin
  if caller is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  insert into public.bug_reports (
    id, user_id, text, route, captured_at,
    app_version, runtime_version, update_id, channel, device
  )
  values (
    p_id, caller, btrim(p_text), p_route, p_captured_at,
    p_app_version, p_runtime_version, p_update_id, p_channel, p_device
  )
  on conflict (id) do nothing;

  select * into result from public.bug_reports where id = p_id and user_id = caller;

  if result.id is null then
    raise exception 'bug report not found' using errcode = '42501';
  end if;

  return result;
end;
$$;

-- Changes the text only. Status, fix and the moment it was noted stay as they are.
create function public.edit_bug(p_id uuid, p_text text)
returns public.bug_reports
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  result public.bug_reports;
begin
  if caller is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  update public.bug_reports
    set text = btrim(p_text)
    where id = p_id and user_id = caller
    returning * into result;

  if result.id is null then
    raise exception 'bug report not found' using errcode = '42501';
  end if;

  return result;
end;
$$;

-- Reopens a closed bug, but only the closing the person saw. A reopen that arrives
-- after the bug was closed again answers with the newer state and changes nothing.
create function public.reopen_bug(p_id uuid, p_seen_status_changed_at timestamptz)
returns public.bug_reports
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  result public.bug_reports;
begin
  if caller is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  update public.bug_reports
    set status = 'open', fixed_note = null, status_changed_at = now()
    where id = p_id
      and user_id = caller
      and status <> 'open'
      and status_changed_at = p_seen_status_changed_at;

  select * into result from public.bug_reports where id = p_id and user_id = caller;

  if result.id is null then
    raise exception 'bug report not found' using errcode = '42501';
  end if;

  return result;
end;
$$;

revoke all on function public.report_bug(uuid, text, text, timestamptz, text, text, text, text, text) from public, anon;
revoke all on function public.edit_bug(uuid, text) from public, anon;
revoke all on function public.reopen_bug(uuid, timestamptz) from public, anon;
grant execute on function public.report_bug(uuid, text, text, timestamptz, text, text, text, text, text) to authenticated;
grant execute on function public.edit_bug(uuid, text) to authenticated;
grant execute on function public.reopen_bug(uuid, timestamptz) to authenticated;
