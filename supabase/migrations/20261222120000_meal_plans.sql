-- The menu of a phase. It hangs from the program the same way the workouts do: read by
-- its owner, written only by the seed script with the service role. What the phone may
-- write is what I did with it: meals eaten, groceries bought, hours, hard days, ratings.

create type public.meal_slot as enum ('breakfast', 'lunch', 'snack', 'dinner');

create table public.meal_plans (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null unique references public.programs (id) on delete cascade,
  name text not null,
  notes text,
  start_date date not null,
  -- The first meal of the plan on its first day. Meals before it never existed.
  start_slot public.meal_slot not null default 'breakfast',
  monthly_budget numeric(8, 2) check (monthly_budget >= 0),
  -- ISO weekday, 1 Monday to 7 Sunday, as in program_schedule.
  shopping_weekday smallint not null default 6 check (shopping_weekday between 1 and 7),
  -- Raw to cooked, as sentences to read. A guide, never something to log against.
  cooked_reference jsonb not null default '[]'::jsonb,
  -- The purchase made before the first full week: date, last day covered, total, items.
  first_purchase jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.foods (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  main_nutrients text[] not null default '{}',
  why text not null,
  tip text,
  image_path text,
  image_credit text,
  image_source_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.meals (
  id uuid primary key default gen_random_uuid(),
  meal_plan_id uuid not null references public.meal_plans (id) on delete cascade,
  weekday smallint not null check (weekday between 1 and 7),
  slot public.meal_slot not null,
  title text not null,
  -- [{ "text": "105 g de arroz", "foods": ["arroz"] }], quantities raw.
  items jsonb not null default '[]'::jsonb,
  why text not null,
  recipe jsonb not null default '[]'::jsonb,
  time time not null,
  -- The picture I took of the dish, in the user-photos bucket.
  image_path text,
  -- The last other idea the AI gave for the same items.
  idea jsonb,
  position smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (meal_plan_id, weekday, slot)
);

create table public.meal_foods (
  meal_id uuid not null references public.meals (id) on delete cascade,
  food_id uuid not null references public.foods (id) on delete restrict,
  position smallint not null default 0,
  primary key (meal_id, food_id)
);

create index meal_foods_food_idx on public.meal_foods (food_id);

create table public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  meal_plan_id uuid not null references public.meal_plans (id) on delete cascade,
  name text not null,
  quantity text not null,
  estimated_price numeric(8, 2) not null check (estimated_price >= 0),
  position smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (meal_plan_id, name)
);

create table public.meal_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  meal_id uuid not null references public.meals (id) on delete cascade,
  local_date date not null,
  done boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, meal_id, local_date)
);

create index meal_logs_meal_idx on public.meal_logs (meal_id);

create table public.shopping_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  shopping_item_id uuid not null references public.shopping_items (id) on delete cascade,
  -- The shopping day that opens the week. A new week is new rows, so old ones stay.
  week_start date not null,
  checked boolean not null default false,
  -- The share still at home: 0 none, 1 all of it. Null when it was never asked.
  leftover numeric(3, 2) check (leftover between 0 and 1),
  paid_price numeric(8, 2) check (paid_price >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, shopping_item_id, week_start)
);

create index shopping_logs_item_idx on public.shopping_logs (shopping_item_id);

-- The hour and the notice of each line of the day. Workout, once the notices are on,
-- follows profiles.settings, which already had a reminder of its own.
create table public.meal_reminders (
  user_id uuid not null references auth.users (id) on delete cascade,
  slot text not null check (
    slot in (
      'wake', 'breakfast', 'walk', 'lunch', 'snack', 'workout', 'dinner', 'sleep', 'shopping'
    )
  ),
  time time not null,
  enabled boolean not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, slot)
);

create table public.hard_days (
  user_id uuid not null references auth.users (id) on delete cascade,
  local_date date not null,
  -- Which of the three small things got done: eat, shower, walk.
  done text[] not null default '{}',
  -- Set when I went back to the plan of the day.
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, local_date)
);

create table public.weekly_checkins (
  user_id uuid not null references auth.users (id) on delete cascade,
  week_start date not null,
  energy smallint check (energy between 0 and 10),
  sleep smallint check (sleep between 0 and 10),
  mood smallint check (mood between 0 and 10),
  libido smallint check (libido between 0 and 10),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, week_start)
);

do $$
declare
  t text;
begin
  foreach t in array array[
    'meal_plans', 'foods', 'meals', 'shopping_items', 'meal_logs', 'shopping_logs',
    'meal_reminders', 'hard_days', 'weekly_checkins'
  ] loop
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
      t || '_set_updated_at', t
    );
  end loop;

  foreach t in array array[
    'meal_plans', 'foods', 'meals', 'meal_foods', 'shopping_items', 'meal_logs',
    'shopping_logs', 'meal_reminders', 'hard_days', 'weekly_checkins'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;

  -- The menu is written by the seed alone.
  foreach t in array array['meal_plans', 'foods', 'meals', 'meal_foods', 'shopping_items'] loop
    execute format('revoke insert, update, delete, truncate on public.%I from authenticated', t);
  end loop;

  foreach t in array array[
    'meal_logs', 'shopping_logs', 'meal_reminders', 'hard_days', 'weekly_checkins'
  ] loop
    execute format(
      'create policy %I on public.%I for all to authenticated
         using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)',
      t || '_owner', t
    );
  end loop;
end;
$$;

create policy foods_read on public.foods
  for select to authenticated using (true);

create policy meal_plans_read on public.meal_plans
  for select to authenticated
  using (
    exists (
      select 1 from public.programs p
      where p.id = program_id and p.user_id = (select auth.uid())
    )
  );

create policy meals_read on public.meals
  for select to authenticated
  using (
    exists (
      select 1
      from public.meal_plans m
      join public.programs p on p.id = m.program_id
      where m.id = meal_plan_id and p.user_id = (select auth.uid())
    )
  );

-- Two columns of a meal are mine to write: the picture of the dish and the last idea.
grant update (image_path, idea) on public.meals to authenticated;

create policy meals_update_own on public.meals
  for update to authenticated
  using (
    exists (
      select 1
      from public.meal_plans m
      join public.programs p on p.id = m.program_id
      where m.id = meal_plan_id and p.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.meal_plans m
      join public.programs p on p.id = m.program_id
      where m.id = meal_plan_id and p.user_id = (select auth.uid())
    )
  );

create policy meal_foods_read on public.meal_foods
  for select to authenticated
  using (
    exists (
      select 1
      from public.meals e
      join public.meal_plans m on m.id = e.meal_plan_id
      join public.programs p on p.id = m.program_id
      where e.id = meal_id and p.user_id = (select auth.uid())
    )
  );

create policy shopping_items_read on public.shopping_items
  for select to authenticated
  using (
    exists (
      select 1
      from public.meal_plans m
      join public.programs p on p.id = m.program_id
      where m.id = meal_plan_id and p.user_id = (select auth.uid())
    )
  );
