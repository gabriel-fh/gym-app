// Copies the still image of each catalog exercise from free-exercise-db into the
// private Storage bucket, so the app never depends on someone else staying online.
// An exercise without a media_ref keeps needs_media true and shows a placeholder.
// Run: npm run db:media
import process from 'node:process';

import { createClient } from '@supabase/supabase-js';

import { SUPABASE_URL, serviceRoleKey } from './supabase-admin.mjs';

const BUCKET = 'exercise-media';
const SOURCE = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises';

const admin = createClient(SUPABASE_URL, serviceRoleKey(), {
  auth: { autoRefreshToken: false, persistSession: false },
});

const { data: exercises, error } = await admin
  .from('exercises')
  .select('id, slug, media_ref, image_path')
  .order('slug');

if (error) {
  process.stderr.write(`${error.message}\n`);
  process.exit(1);
}

let copied = 0;
let skipped = 0;
let missing = 0;

for (const exercise of exercises) {
  if (!exercise.media_ref) {
    missing += 1;
    process.stdout.write(`${exercise.slug}: sem media_ref, segue sem imagem\n`);
    continue;
  }

  if (exercise.image_path) {
    skipped += 1;
    continue;
  }

  const sourceUrl = `${SOURCE}/${exercise.media_ref}/0.jpg`;
  const response = await fetch(sourceUrl);

  if (!response.ok) {
    missing += 1;
    process.stdout.write(`${exercise.slug}: ${sourceUrl} respondeu ${response.status}\n`);
    continue;
  }

  const body = new Uint8Array(await response.arrayBuffer());
  const objectPath = `${exercise.slug}.jpg`;

  const uploaded = await admin.storage
    .from(BUCKET)
    .upload(objectPath, body, { contentType: 'image/jpeg', upsert: true });

  if (uploaded.error) {
    process.stderr.write(`${exercise.slug}: ${uploaded.error.message}\n`);
    process.exit(1);
  }

  const updated = await admin
    .from('exercises')
    .update({ image_path: objectPath, image_source_url: sourceUrl, needs_media: false })
    .eq('id', exercise.id);

  if (updated.error) {
    process.stderr.write(`${exercise.slug}: ${updated.error.message}\n`);
    process.exit(1);
  }

  copied += 1;
  process.stdout.write(`${exercise.slug}: ok\n`);
}

process.stdout.write(`\ncopiados ${copied}, ja tinham ${skipped}, sem imagem ${missing}\n`);
