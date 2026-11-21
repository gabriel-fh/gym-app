-- A picture of the movement as I do it, on my own bar. The catalog stays as it was
-- seeded: this is an override that sits beside it, the same shape as exercise_notes.
create table public.exercise_images (
  user_id uuid not null references auth.users (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete cascade,
  image_path text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, exercise_id)
);

create index exercise_images_user_idx on public.exercise_images (user_id, updated_at desc);

create trigger exercise_images_set_updated_at
  before update on public.exercise_images
  for each row execute function public.set_updated_at();

alter table public.exercise_images enable row level security;

create policy exercise_images_owner on public.exercise_images
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- The user writes only under their own folder, and the seeded images stay untouchable.
create policy exercise_media_write_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'exercise-media'
    and (storage.foldername(name))[1] = 'user'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );

create policy exercise_media_update_own on storage.objects
  for update to authenticated
  using (
    bucket_id = 'exercise-media'
    and (storage.foldername(name))[1] = 'user'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );

create policy exercise_media_delete_own on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'exercise-media'
    and (storage.foldername(name))[1] = 'user'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );
