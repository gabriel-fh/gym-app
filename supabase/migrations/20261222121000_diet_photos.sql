-- Two private buckets. The foods are catalog pictures, read by whoever is signed in and
-- written by the seed. The photos I take (the dish, my body once a month) sit in a
-- bucket of their own, where even reading is limited to the owner of the folder.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('food-media', 'food-media', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('user-photos', 'user-photos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy food_media_read on storage.objects
  for select to authenticated
  using (bucket_id = 'food-media');

create policy user_photos_owner on storage.objects
  for all to authenticated
  using (
    bucket_id = 'user-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'user-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
