create role anon; create role authenticated; create role service_role;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create type coach_role as enum ('user', 'assistant');
create or replace function public.set_updated_at() returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end; $$;
create table public.coach_messages (id uuid primary key, user_id uuid not null references auth.users (id) on delete cascade, role coach_role not null, content text not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
insert into auth.users values ('00000000-0000-0000-0000-00000000000a');
