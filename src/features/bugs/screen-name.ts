import { strings } from '@/strings';

/** The screens a bug can be noted on, by the route kept with it. */
const NAMES: Record<string, string> = {
  '/(tabs)': strings.tabs.today,
  '/(tabs)/index': strings.tabs.today,
  '/(tabs)/diet': strings.tabs.diet,
  '/(tabs)/progress': strings.tabs.progress,
  '/(tabs)/coach': strings.tabs.coach,
  '/(tabs)/profile': strings.tabs.profile,
  '/assessment/[kind]': strings.bugs.screens.assessment,
  '/bugs': strings.bugs.list,
  '/calendar': strings.calendar.title,
  '/diet/reminders': strings.diet.reminders,
  '/diet/rules': strings.diet.rules,
  '/exercise/[id]': strings.bugs.screens.exercise,
  '/movement/[id]': strings.bugs.screens.movement,
  '/phase': strings.phase.title,
  '/phases': strings.progress.phases,
  '/records': strings.progress.records,
  '/session': strings.bugs.screens.session,
  '/settings': strings.settings.title,
  '/workout/[id]': strings.bugs.screens.workout,
};

/** The name the screen carries in the app. A route with none is shown as it was kept. */
export function screenName(route: string): string {
  return NAMES[route] ?? route;
}
