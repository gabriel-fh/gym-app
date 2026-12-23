// Loads a menu into a phase that already exists: foods with their pictures, the 28 meals
// of the week and the shopping list. Running it again rewrites the same rows by their
// natural keys, so what was logged against them stays, and nothing of training is touched.
// Run: npm run db:seed:diet -- <program id> [supabase/seed/diet/phase-N.json]
//      npm run db:seed:diet -- --photos    (only the pictures of the foods, no menu)
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

import { createClient } from '@supabase/supabase-js';
import sharp from 'sharp';

import { SUPABASE_URL, serviceRoleKey } from './supabase-admin.mjs';

const SEED = path.join(process.cwd(), 'supabase', 'seed', 'diet');
const BUCKET = 'food-media';
const SLOTS = ['breakfast', 'lunch', 'snack', 'dinner'];

const photosOnly = process.argv[2] === '--photos';
const programId = process.argv[2];
const file = (photosOnly ? undefined : process.argv[3]) ?? path.join(SEED, 'phase-1.json');

if (!programId) {
  process.stderr.write('Usage: npm run db:seed:diet -- <program id> [menu file]\n');
  process.exit(1);
}

/** The word that names each food inside an item, "repolho refogado" included. */
const WORDS = {
  aveia: 'aveia',
  leite: 'leite',
  banana: 'banana',
  ovo: 'ovo',
  frango: 'frango',
  arroz: 'arroz',
  feijao: 'feijão',
  'batata-doce': 'batata-doce',
  cenoura: 'cenoura',
  repolho: 'repolho',
  folhas: 'folhas',
};

function foodsIn(text) {
  const lower = text.toLowerCase();
  const found = Object.keys(WORDS).filter((slug) => lower.includes(WORDS[slug]));
  assert.ok(found.length > 0, `no food recognized in "${text}"`);
  return found;
}

/** "750 g de peito de frango" is 750 g, and "20 ovos" is 20 units. */
function quantityIn(text) {
  const [, number, unit] = text.match(/^([\d.,]+)\s+(?:(g|kg|ml|L|maço)\s+de\s)?/) ?? [];
  assert.ok(number, `no quantity in "${text}"`);
  return `${number} ${unit ?? (number === '1' ? 'unidade' : 'unidades')}`;
}

const menu = JSON.parse(await readFile(path.resolve(file), 'utf8'));
const credits = JSON.parse(await readFile(path.join(SEED, 'photos', 'credits.json'), 'utf8'));

const meals = [1, 2, 3, 4, 5, 6, 7].flatMap((weekday) =>
  SLOTS.map((slot, position) => {
    const meal = menu.days[weekday]?.[slot] ?? menu.every_day?.[slot];
    assert.ok(meal, `day ${weekday} has no ${slot}`);
    assert.ok(meal.title && meal.why && meal.recipe.length > 0, `day ${weekday} ${slot} is short`);

    return {
      weekday,
      slot,
      position,
      title: meal.title,
      items: meal.items.map((text) => ({ text, foods: foodsIn(text) })),
      why: meal.why,
      recipe: meal.recipe,
      time: menu.times[slot],
    };
  }),
);

assert.equal(meals.length, 28);

const slugs = new Set(menu.foods.map((food) => food.slug));
for (const meal of meals) {
  for (const slug of meal.items.flatMap((item) => item.foods)) {
    assert.ok(slugs.has(slug), `${slug} is eaten but not described`);
  }
}
for (const slug of slugs) {
  assert.ok(credits[slug], `${slug} has no picture`);
}

const listed = new Map(menu.shopping.map((item) => [foodsIn(item.name)[0], item.name]));
const firstPurchase = menu.first_purchase && {
  ...menu.first_purchase,
  items: menu.first_purchase.items.map((text) => {
    const name = listed.get(foodsIn(text)[0]);
    assert.ok(name, `"${text}" is not on the shopping list`);
    return { name, quantity: quantityIn(text), text };
  }),
};

const admin = createClient(SUPABASE_URL, serviceRoleKey(), {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function run(what, request) {
  const { data, error } = await request;
  if (error) {
    process.stderr.write(`${what}: ${error.message}\n`);
    process.exit(1);
  }
  return data;
}

if (!photosOnly) {
  await run('phase', admin.from('programs').select('id').eq('id', programId).single());
}

// Drawn at most as wide as the phone, so the 960 px original goes up as a 640 px WebP: less
// than half the bytes. The name carries the size, and a new name is a new cache entry.
const pictureOf = (slug) => `${slug}-640.webp`;

for (const slug of slugs) {
  const original = await readFile(path.join(SEED, 'photos', `${slug}.jpg`));
  const body = await sharp(original)
    .resize({ width: 640, withoutEnlargement: true })
    .webp({ quality: 75 })
    .toBuffer();

  await run(
    `picture of ${slug}`,
    admin.storage
      .from(BUCKET)
      .upload(pictureOf(slug), body, { contentType: 'image/webp', upsert: true }),
  );
}

if (photosOnly) {
  for (const slug of slugs) {
    await run(
      `path of ${slug}`,
      admin
        .from('foods')
        .update({ image_path: pictureOf(slug) })
        .eq('slug', slug)
        .select('slug')
        .single(),
    );
  }
  process.stdout.write(`${slugs.size} pictures updated\n`);
  process.exit(0);
}

const foods = await run(
  'foods',
  admin
    .from('foods')
    .upsert(
      menu.foods.map((food) => ({
        ...food,
        image_path: pictureOf(food.slug),
        image_credit: `${credits[food.slug].author}, ${credits[food.slug].license}`,
        image_source_url: credits[food.slug].source,
      })),
      { onConflict: 'slug' },
    )
    .select('id, slug'),
);
const foodId = new Map(foods.map((food) => [food.slug, food.id]));

const plan = await run(
  'plan',
  admin
    .from('meal_plans')
    .upsert(
      {
        program_id: programId,
        name: menu.name,
        notes: menu.notes,
        start_date: menu.start_date,
        start_slot: menu.start_slot,
        monthly_budget: menu.monthly_budget,
        shopping_weekday: menu.shopping_weekday,
        cooked_reference: menu.cooked_reference,
        first_purchase: firstPurchase,
      },
      { onConflict: 'program_id' },
    )
    .select('id')
    .single(),
);

const saved = await run(
  'meals',
  admin
    .from('meals')
    .upsert(
      meals.map((meal) => ({ ...meal, meal_plan_id: plan.id })),
      { onConflict: 'meal_plan_id,weekday,slot' },
    )
    .select('id, weekday, slot'),
);

await run(
  'foods of the meals',
  admin.from('meal_foods').upsert(
    saved.flatMap((row) => {
      const meal = meals.find((one) => one.weekday === row.weekday && one.slot === row.slot);
      return [...new Set(meal.items.flatMap((item) => item.foods))].map((slug, position) => ({
        meal_id: row.id,
        food_id: foodId.get(slug),
        position,
      }));
    }),
    { onConflict: 'meal_id,food_id' },
  ),
);

await run(
  'shopping',
  admin.from('shopping_items').upsert(
    menu.shopping.map((item, position) => ({ ...item, position, meal_plan_id: plan.id })),
    { onConflict: 'meal_plan_id,name' },
  ),
);

process.stdout.write(
  `${menu.name}: ${saved.length} meals, ${foods.length} foods, ${menu.shopping.length} items\n`,
);
