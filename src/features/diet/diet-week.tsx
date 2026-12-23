import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Body, Caption, Muted } from '@/components/ui/typography';
import type { LocalDate } from '@/lib/local-date';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

import { TIME_WIDTH } from './meal-card';
import { mealsOn, type Food, type Meal, type MealPlan } from './model';
import { MealStrip, withPictures } from './photos';
import { itemsText } from './portion';
import type { Training } from './training';
import { TrainingTile } from './training-tile';
import { dayTitle, fill, shortDate } from './words';

type Props = {
  dates: readonly LocalDate[];
  today: LocalDate;
  foods: readonly Food[];
  /** The menu each date eats from, which changes with the phase. */
  planFor: (date: LocalDate) => MealPlan | null;
  training: ReadonlyMap<LocalDate, Training>;
  /** Days that asked for three small things and count as done. */
  hard: readonly LocalDate[];
  onRecipe: (meal: Meal) => void;
};

type Day = {
  date: LocalDate;
  meals: Meal[];
  training: Training | null;
  hard: boolean;
  /** When the plan starts, for a day before it. */
  startsOn: LocalDate | null;
};

const TABULAR = { fontVariant: ['tabular-nums' as const] };
const STRIP_HEIGHT = 52;

/** The two meals that change from one day to the next. */
function mainMeals(meals: readonly Meal[]): Meal[] {
  return meals.filter((meal) => meal.slot === 'lunch' || meal.slot === 'dinner');
}

/** What the day asks for beside its meals. The letter on the tile already names a workout. */
function wordsOf({ hard, training }: Day): string | null {
  if (hard) {
    return strings.diet.hard.weekDay;
  }
  if (training?.kind === 'rest') {
    return strings.diet.rest;
  }
  return training && !training.code ? strings.diet.trained : null;
}

function spokenDay(day: Day, today: LocalDate): string {
  const code = day.training?.kind === 'workout' ? day.training.code : null;

  return [
    day.date === today ? strings.diet.today : null,
    dayTitle(day.date),
    code ? fill(strings.diet.workout, code) : null,
    wordsOf(day),
    ...mainMeals(day.meals).map((meal) => `${meal.time}, ${meal.title}`),
  ]
    .filter(Boolean)
    .join('. ');
}

/** Days with nothing on the menu: loose on the page, and the reason said once for all. */
function EmptyDays({ days, today }: { days: readonly Day[]; today: LocalDate }) {
  return (
    <View className="px-4 pb-1">
      {days.map((day, index) => {
        const words = wordsOf(day);

        return (
          <View key={day.date}>
            <View
              accessible
              accessibilityLabel={spokenDay(day, today)}
              className="min-h-10 flex-row items-center"
            >
              <View style={{ width: TIME_WIDTH }}>
                <TrainingTile training={day.training} today={day.date === today} onPage />
              </View>
              <Muted className={`flex-1 ${day.date === today ? 'text-text' : ''}`}>
                {dayTitle(day.date)}
              </Muted>
              {day.hard && words ? <Muted className="shrink">{words}</Muted> : null}
            </View>
            {day.startsOn && day.startsOn !== days[index + 1]?.startsOn ? (
              <Caption style={{ paddingLeft: TIME_WIDTH }}>
                {fill(strings.diet.beforeStart, shortDate(day.startsOn))}
              </Caption>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

function MealRow({
  meal,
  foods,
  onPress,
}: {
  meal: Meal;
  foods: readonly Food[];
  onPress: () => void;
}) {
  const colors = useThemeColors();
  const pictured = withPictures(meal, foods);
  const items = itemsText(meal.items);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${meal.time}, ${meal.title}. ${items}. ${strings.diet.seeRecipe}`}
      onPress={onPress}
      className="min-h-11 flex-row pb-2.5 pt-2 active:opacity-60"
    >
      <Muted style={[{ width: TIME_WIDTH }, TABULAR]}>{meal.time}</Muted>
      <View className="flex-1 gap-1.5">
        <View className="flex-row items-center">
          <Body className="flex-1 font-semibold">{meal.title}</Body>
          <View className="-mr-1">
            <MaterialCommunityIcons name="chevron-right" size={20} color={colors.textMuted} />
          </View>
        </View>
        {pictured ? (
          <MealStrip meal={pictured} foods={foods} height={STRIP_HEIGHT} corners="md" />
        ) : null}
        <Caption>{items}</Caption>
      </View>
    </Pressable>
  );
}

function DayCard({
  day,
  today,
  foods,
  expanded,
  onToggle,
  onRecipe,
}: {
  day: Day;
  today: LocalDate;
  foods: readonly Food[];
  expanded: boolean;
  onToggle: () => void;
  onRecipe: (meal: Meal) => void;
}) {
  const colors = useThemeColors();
  const words = wordsOf(day);

  return (
    <View className="rounded-lg bg-surface">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={spokenDay(day, today)}
        onPress={onToggle}
        className={`px-4 active:opacity-60 ${expanded ? '' : 'pb-3.5'}`}
      >
        <View className="min-h-14 flex-row items-center">
          <View style={{ width: TIME_WIDTH }}>
            <TrainingTile training={day.training} today={day.date === today} />
          </View>
          <View className="flex-1 flex-row flex-wrap items-center justify-between gap-x-3">
            <Body className="font-semibold">{dayTitle(day.date)}</Body>
            {words ? <Muted>{words}</Muted> : null}
          </View>
          <View className="-mr-1 ml-2">
            <MaterialCommunityIcons
              name={expanded ? 'chevron-up' : 'chevron-down'}
              size={22}
              color={colors.textMuted}
            />
          </View>
        </View>

        {expanded
          ? null
          : mainMeals(day.meals).map((meal) => (
              <View key={meal.id} className="min-h-[26px] flex-row">
                <Muted style={[{ width: TIME_WIDTH }, TABULAR]}>{meal.time}</Muted>
                <Body className="flex-1">{meal.title}</Body>
              </View>
            ))}
      </Pressable>

      {/* The pictures are only mounted here, so a closed week asks for none. */}
      {expanded ? (
        <View className="px-4 pb-2">
          {day.meals.map((meal) => (
            <MealRow key={meal.id} meal={meal} foods={foods} onPress={() => onRecipe(meal)} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

/**
 * Sunday to Saturday. A day opens where it stands and leaves the others as they are, so two
 * can be read side by side and nothing above the finger moves. The registry's accordions
 * bring a pop and a spring this list does not need.
 */
export function DietWeek({ dates, today, foods, planFor, training, hard, onRecipe }: Props) {
  const [open, setOpen] = useState<readonly LocalDate[]>([]);

  const blocks: Day[][] = [];
  for (const date of dates) {
    const plan = planFor(date);
    const day: Day = {
      date,
      meals: plan ? mealsOn(plan, date) : [],
      training: training.get(date) ?? null,
      hard: hard.includes(date),
      startsOn: plan && date < plan.startDate ? plan.startDate : null,
    };
    const last = blocks[blocks.length - 1];

    if (last && last[0].meals.length === 0 && day.meals.length === 0) {
      last.push(day);
    } else {
      blocks.push([day]);
    }
  }

  return (
    <View className={`gap-2.5 ${blocks[0]?.[0].meals.length === 0 ? '-mt-1.5' : ''}`}>
      {blocks.map((block) => {
        const [day] = block;

        return day.meals.length === 0 ? (
          <EmptyDays key={day.date} days={block} today={today} />
        ) : (
          <DayCard
            key={day.date}
            day={day}
            today={today}
            foods={foods}
            expanded={open.includes(day.date)}
            onToggle={() =>
              setOpen((now) =>
                now.includes(day.date)
                  ? now.filter((date) => date !== day.date)
                  : [...now, day.date],
              )
            }
            onRecipe={onRecipe}
          />
        );
      })}
    </View>
  );
}
