// Proof that row level security holds: two throwaway accounts, and neither one can
// read or write anything belonging to the other. Runs against the real project, so
// it needs the service role; see README. Run with: npm run test:rls
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import test, { after, before } from 'node:test';

import { createClient } from '@supabase/supabase-js';

import { SUPABASE_URL, serviceRoleKey } from '../../scripts/supabase-admin.mjs';

const PUBLISHABLE_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const PASSWORD = `Rls!${randomUUID()}`;

const admin = createClient(SUPABASE_URL, serviceRoleKey(), {
  auth: { autoRefreshToken: false, persistSession: false },
});

const people = { alice: null, bob: null };

async function createPerson(label) {
  const email = `rls-${label}-${randomUUID()}@gym-app.test`;
  const created = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
  });

  assert.equal(created.error, null, `could not create ${label}: ${created.error?.message}`);

  const client = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const signedIn = await client.auth.signInWithPassword({ email, password: PASSWORD });
  assert.equal(signedIn.error, null, `could not sign ${label} in: ${signedIn.error?.message}`);

  return { id: created.data.user.id, email, client };
}

before(async () => {
  assert.ok(
    PUBLISHABLE_KEY,
    'EXPO_PUBLIC_SUPABASE_ANON_KEY is missing. Copy .env.example to .env first.',
  );

  people.alice = await createPerson('alice');
  people.bob = await createPerson('bob');

  // Alice owns a phase, so there is something of hers for Bob to fail to reach.
  const contract = JSON.parse(
    await readFile(path.join(process.cwd(), 'supabase', 'seed', 'phase-1.json'), 'utf8'),
  );

  const imported = await admin.rpc('import_program', {
    payload: contract,
    target_user: people.alice.id,
  });

  assert.equal(imported.error, null, `import_program failed: ${imported.error?.message}`);
  people.alice.programId = imported.data;

  const session = await people.alice.client.from('sessions').insert({
    id: randomUUID(),
    user_id: people.alice.id,
    program_id: people.alice.programId,
    local_date: '2026-11-23',
    kind: 'workout',
  });

  assert.equal(session.error, null, `Alice could not log her own session: ${session.error?.message}`);
});

after(async () => {
  for (const person of Object.values(people)) {
    if (person?.id) {
      await admin.auth.admin.deleteUser(person.id);
    }
  }
});

test('the catalog is readable by any signed-in account', async () => {
  const { data, error } = await people.bob.client.from('exercises').select('slug').limit(1);

  assert.equal(error, null);
  assert.ok(data.length > 0, 'the catalog came back empty');
});

test('Bob cannot read the phase that belongs to Alice', async () => {
  const { data, error } = await people.bob.client.from('programs').select('id');

  assert.equal(error, null);
  assert.deepEqual(data, [], 'Bob saw a phase that is not his');
});

test('Bob cannot read the workouts hanging off that phase', async () => {
  for (const table of [
    'program_workouts',
    'program_workout_exercises',
    'program_week_overrides',
    'program_schedule',
    'program_schedule_overrides',
    'program_assessments',
    'program_assessment_items',
    'habits',
  ]) {
    const { data, error } = await people.bob.client.from(table).select('id');

    assert.equal(error, null, `${table} errored instead of filtering`);
    assert.deepEqual(data, [], `Bob saw rows in ${table}`);
  }
});

test('Bob cannot read the training Alice logged', async () => {
  const { data, error } = await people.bob.client.from('sessions').select('id');

  assert.equal(error, null);
  assert.deepEqual(data, [], 'Bob saw a session that is not his');
});

test('Bob cannot read the profile of Alice', async () => {
  const { data, error } = await people.bob.client
    .from('profiles')
    .select('id')
    .eq('id', people.alice.id);

  assert.equal(error, null);
  assert.deepEqual(data, [], 'Bob saw the profile of Alice');
});

test('Bob cannot write a row that claims to belong to Alice', async () => {
  const { error } = await people.bob.client.from('sessions').insert({
    id: randomUUID(),
    user_id: people.alice.id,
    local_date: '2026-11-24',
    kind: 'workout',
  });

  assert.ok(error, 'the insert was accepted');
  assert.match(error.message, /row-level security/i);
});

test('Bob cannot change the phase of Alice through the status function', async () => {
  const { error } = await people.bob.client.rpc('set_program_status', {
    program_id: people.alice.programId,
    next_status: 'active',
  });

  assert.ok(error, 'the call was accepted');
  assert.match(error.message, /program not found/i);
});

test('nobody signed in can write to the program tables directly', async () => {
  const { error } = await people.alice.client.from('programs').insert({
    user_id: people.alice.id,
    phase_number: 99,
    name: 'Fase pirata',
    starts_on: '2026-12-01',
    ends_on: '2026-12-28',
    weeks: 4,
  });

  assert.ok(error, 'a program was written straight from the app role');
  assert.match(error.message, /row-level security/i);
});

test('nobody signed in can import a program', async () => {
  const { error } = await people.alice.client.rpc('import_program', {
    payload: { contract_version: 1 },
    target_user: people.alice.id,
  });

  assert.ok(error, 'import_program ran without the service role');
});

test('Alice still reads everything of her own', async () => {
  const program = await people.alice.client.from('programs').select('id, status, phase_number');
  assert.equal(program.error, null);
  assert.equal(program.data.length, 1);
  assert.equal(program.data[0].status, 'scheduled');

  const workouts = await people.alice.client.from('program_workouts').select('code');
  assert.equal(workouts.error, null);
  assert.deepEqual(
    workouts.data.map((row) => row.code).sort(),
    ['A', 'B', 'C'],
  );

  const sessions = await people.alice.client.from('sessions').select('id');
  assert.equal(sessions.error, null);
  assert.equal(sessions.data.length, 1);
});
