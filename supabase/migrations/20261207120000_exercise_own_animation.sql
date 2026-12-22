-- A clip of the movement as I do it, turned into a GIF on the phone. It goes beside the
-- still, which lists keep drawing: the GIF is megabytes and belongs to the open movement.
alter table public.exercise_images add column animation_path text;

-- The app that wrote only stills knows nothing of the column. A still it puts in place of
-- mine would be left with the GIF of the picture before, so a still that changes takes
-- the GIF with it unless the same write names the GIF too.
create function public.exercise_images_keep_pair()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.image_path is distinct from old.image_path
    and new.animation_path is not distinct from old.animation_path then
    new.animation_path := null;
  end if;

  return new;
end;
$$;

create trigger exercise_images_keep_pair
  before update on public.exercise_images
  for each row execute function public.exercise_images_keep_pair();

-- A GIF of twenty seconds does not fit in the five megabytes a still was given.
update storage.buckets
set
  file_size_limit = 12582912,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
where id = 'exercise-media';
