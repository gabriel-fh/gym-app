import { phaseOn } from '@/features/phase/schedule';
import type { Checkin, Diet, Habit, HabitLog } from '@/features/diet/use-diet';
import type { LocalDate } from '@/lib/local-date';

/** The habits this focus gathers, by the word that names each one in the phase. */
const WORDS = ['sono', 'caminhada', 'assoalho'] as const;

export type Cell = 'done' | 'part' | 'none' | 'ahead';
export type HabitWeek = { habit: Habit; cells: Cell[]; today: HabitLog | null };

/** Sleep, walks and pelvic floor over a week, from the marks the app already keeps. */
export function habitWeeks(diet: Diet, dates: readonly LocalDate[], today: LocalDate): HabitWeek[] {
  const phaseId = phaseOn(diet.phases, today)?.id;
  const own = diet.habits.filter((habit) => habit.programId === phaseId);

  return WORDS.flatMap((word) =>
    own.filter((habit) => habit.name.toLowerCase().includes(word)),
  ).map((habit) => ({
    habit,
    today: diet.habitLogs.find((log) => log.habitId === habit.id && log.date === today) ?? null,
    cells: dates.map((date): Cell => {
      const count =
        diet.habitLogs.find((log) => log.habitId === habit.id && log.date === date)?.count ?? 0;

      if (count >= habit.times) {
        return 'done';
      }
      return count > 0 ? 'part' : date > today ? 'ahead' : 'none';
    }),
  }));
}

export const RATINGS = ['energy', 'sleep', 'mood', 'libido'] as const;
export type Rating = (typeof RATINGS)[number];

/** The week as it was answered, or blank. */
export function checkinOf(diet: Diet, weekStart: LocalDate): Checkin {
  return (
    diet.checkins.find((row) => row.weekStart === weekStart) ?? {
      weekStart,
      energy: null,
      sleep: null,
      mood: null,
      libido: null,
    }
  );
}
