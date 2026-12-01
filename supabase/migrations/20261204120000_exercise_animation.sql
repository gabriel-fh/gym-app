-- A movement can now carry an animation besides its still: the still stays what lists
-- show, the animation is what the movement's own screen plays. Both name their source,
-- because the drawings and the photos come under licences that ask for credit.

alter table public.exercises add column animation_path text;
alter table public.exercises add column animation_credit text;
alter table public.exercises add column animation_source_url text;
alter table public.exercises add column image_credit text;

-- Reading the bucket was open to any signed-in account, the pictures other people put
-- under their own folder included. The catalog stays readable by everyone signed in;
-- a folder under user/ only by its owner.
drop policy exercise_media_read on storage.objects;

create policy exercise_media_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'exercise-media'
    and (
      (storage.foldername(name))[1] is distinct from 'user'
      or (storage.foldername(name))[2] = (select auth.uid())::text
    )
  );
