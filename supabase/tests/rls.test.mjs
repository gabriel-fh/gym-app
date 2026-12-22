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

  assert.equal(
    session.error,
    null,
    `Alice could not log her own session: ${session.error?.message}`,
  );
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
  assert.deepEqual(workouts.data.map((row) => row.code).sort(), ['A', 'B', 'C']);

  const sessions = await people.alice.client.from('sessions').select('id');
  assert.equal(sessions.error, null);
  assert.equal(sessions.data.length, 1);
});

/** A menu of Alice's own, written with the service role the way the seed writes it. */
async function menuOfAlice() {
  const food = await admin.from('foods').select('id').limit(1).single();
  assert.equal(food.error, null, 'no food in the catalog, run db:seed:diet first');

  const plan = await admin
    .from('meal_plans')
    .upsert(
      { program_id: people.alice.programId, name: 'Teste', start_date: '2026-11-23' },
      { onConflict: 'program_id' },
    )
    .select('id')
    .single();
  assert.equal(plan.error, null);

  const meal = await admin
    .from('meals')
    .upsert(
      {
        meal_plan_id: plan.data.id,
        weekday: 1,
        slot: 'lunch',
        title: 'Prato',
        why: 'Teste',
        time: '12:30',
      },
      { onConflict: 'meal_plan_id,weekday,slot' },
    )
    .select('id')
    .single();
  assert.equal(meal.error, null);

  const link = await admin
    .from('meal_foods')
    .upsert({ meal_id: meal.data.id, food_id: food.data.id }, { onConflict: 'meal_id,food_id' });
  assert.equal(link.error, null);

  const item = await admin
    .from('shopping_items')
    .upsert(
      { meal_plan_id: plan.data.id, name: 'Arroz', quantity: '1 kg', estimated_price: 5 },
      { onConflict: 'meal_plan_id,name' },
    )
    .select('id')
    .single();
  assert.equal(item.error, null);

  return { planId: plan.data.id, mealId: meal.data.id, itemId: item.data.id };
}

test('the menu is read by its owner and by nobody else', async () => {
  await menuOfAlice();

  for (const [table, column] of [
    ['meal_plans', 'id'],
    ['meals', 'id'],
    ['meal_foods', 'meal_id'],
    ['shopping_items', 'id'],
  ]) {
    const mine = await people.alice.client.from(table).select(column);
    assert.equal(mine.error, null, `${table} errored for its owner`);
    assert.equal(mine.data.length, 1, `Alice cannot read her own ${table}`);

    const other = await people.bob.client.from(table).select(column);
    assert.equal(other.error, null, `${table} errored instead of filtering`);
    assert.deepEqual(other.data, [], `Bob saw rows in ${table}`);
  }
});

test('of a meal, its owner writes the picture and the idea, and nothing else', async () => {
  const { mealId } = await menuOfAlice();

  const picture = await people.alice.client
    .from('meals')
    .update({ image_path: `${people.alice.id}/meals/x.jpg` })
    .eq('id', mealId)
    .select('id');
  assert.equal(picture.error, null);
  assert.equal(picture.data.length, 1);

  const title = await people.alice.client
    .from('meals')
    .update({ title: 'Outro prato' })
    .eq('id', mealId);
  assert.ok(title.error, 'the title of a meal was written from the app role');

  const bob = await people.bob.client
    .from('meals')
    .update({ image_path: 'bob.jpg' })
    .eq('id', mealId)
    .select('id');
  assert.equal(bob.error, null);
  assert.deepEqual(bob.data, [], 'Bob changed the picture of a meal of Alice');
});

test('what I log about the diet is mine alone', async () => {
  const { mealId, itemId } = await menuOfAlice();
  const rows = {
    meal_logs: { meal_id: mealId, local_date: '2026-11-23' },
    shopping_logs: { shopping_item_id: itemId, week_start: '2026-11-21', checked: true },
    meal_reminders: { slot: 'lunch', time: '12:30', enabled: true },
    hard_days: { local_date: '2026-11-24' },
    weekly_checkins: { week_start: '2026-11-22', energy: 7 },
  };

  for (const [table, row] of Object.entries(rows)) {
    const mine = await people.alice.client.from(table).insert({ user_id: people.alice.id, ...row });
    assert.equal(mine.error, null, `Alice could not write ${table}: ${mine.error?.message}`);

    const read = await people.bob.client.from(table).select('user_id');
    assert.equal(read.error, null, `${table} errored instead of filtering`);
    assert.deepEqual(read.data, [], `Bob saw rows in ${table}`);

    const forged = await people.bob.client.from(table).insert({ user_id: people.alice.id, ...row });
    assert.ok(forged.error, `Bob wrote ${table} as Alice`);
    assert.match(forged.error.message, /row-level security/i);
  }
});

test('a photo I took is read only by me', async () => {
  const image = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' });
  const mine = `${people.alice.id}/meals/${randomUUID()}.jpg`;
  const photos = (person) => person.client.storage.from('user-photos');

  const sent = await photos(people.alice).upload(mine, image, { contentType: 'image/jpeg' });
  assert.equal(sent.error, null, sent.error?.message);

  try {
    const own = await photos(people.alice).createSignedUrl(mine, 60);
    assert.equal(own.error, null);

    const other = await photos(people.bob).createSignedUrl(mine, 60);
    assert.ok(other.error, 'Bob signed a photo of Alice');

    const listed = await photos(people.bob).list(`${people.alice.id}/meals`);
    assert.deepEqual(listed.data ?? [], [], 'Bob listed the photos of Alice');

    const forged = await photos(people.bob).upload(
      `${people.alice.id}/meals/${randomUUID()}.jpg`,
      image,
      { contentType: 'image/jpeg' },
    );
    assert.ok(forged.error, 'Bob wrote into the folder of Alice');
  } finally {
    await photos(people.alice).remove([mine]);
  }
});
