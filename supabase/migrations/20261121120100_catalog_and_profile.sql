-- Exercise catalog (shared, read-only for the app) and the single user profile.

create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text,
  cues text[] not null default '{}',
  muscle_group text,
  equipment text[] not null default '{}',
  tracking exercise_tracking not null default 'reps',
  per_side boolean not null default false,
  video_url text,
  video_kind video_kind,
  media_ref text,
  media_match media_match,
  image_path text,
  image_source_url text,
  needs_media boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint exercises_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint exercises_video_kind_needs_url check (video_url is null or video_kind is not null)
);

create trigger exercises_set_updated_at
  before update on public.exercises
  for each row execute function public.set_updated_at();

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  height_cm numeric(5, 1),
  equipment text[] not null default '{}',
  goals text[] not null default '{}',
  settings jsonb not null default '{}'::jsonb,
  onboarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_height_range check (height_cm is null or height_cm between 50 and 300)
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- A profile row has to exist the moment the account does, or the first write races signup.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
