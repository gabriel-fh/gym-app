-- Exercise images live in a private bucket. The app reads them through signed URLs;
-- only the ingest script and the ingest-media function write, with the service role.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('exercise-media', 'exercise-media', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy exercise_media_read on storage.objects
  for select to authenticated
  using (bucket_id = 'exercise-media');
