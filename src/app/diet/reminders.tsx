import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { Back } from '@/components/ui/back';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/reacticx/primitives/switch';
import { Screen } from '@/components/ui/screen';
import { Body, Caption, Headline, Muted } from '@/components/ui/typography';
import { useSession } from '@/features/auth/session-provider';
import { DietSheet } from '@/features/diet/diet-sheet';
import { RemindersSkeleton } from '@/features/diet/diet-skeleton';
import { planOn } from '@/features/diet/model';
import { writeReminder } from '@/features/diet/persist';
import {
  clockOf,
  scheduleOf,
  withWorkoutHour,
  type Reminder,
  type Schedule,
} from '@/features/diet/routine';
import { isMealSlot, type DaySlot } from '@/features/diet/schema';
import { useDiet } from '@/features/diet/use-diet';
import { fill } from '@/features/diet/words';
import { saveSettings } from '@/features/settings/persist';
import { isQuiet } from '@/features/settings/reminders';
import { parseSettings, type UserSettings } from '@/features/settings/settings';
import { Stepper } from '@/features/settings/stepper';
import { getNotificationPermission, requestNotificationPermission } from '@/lib/notifications';
import { useLocalDate } from '@/lib/use-local-date';
import { strings } from '@/strings';
import { useScheme } from '@/theme';

const DAY: readonly DaySlot[] = [
  'wake',
  'breakfast',
  'walk',
  'lunch',
  'snack',
  'workout',
  'dinner',
  'sleep',
];

function nameOf(slot: DaySlot): string {
  return isMealSlot(slot) ? strings.diet.slots[slot] : strings.diet.lines[slot];
}

const MINUTE_STEP = 15;

function pad(value: number): string {
  return value.toString().padStart(2, '0');
}

function partsOf(time: string) {
  const [hour, minute] = time.split(':').map(Number);
  return { hour, minute };
}

export default function DietRemindersScreen() {
  const { session, profile, refreshProfile } = useSession();
  const userId = session?.user.id;
  const today = useLocalDate();
  const { diet, isLoading, refetch } = useDiet(userId);
  const scheme = useScheme();
  const plan = diet ? planOn(diet.phases, diet.plans, today) : null;

  const [settings, setSettings] = useState(() => parseSettings(profile?.settings));
  const [denied, setDenied] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [editing, setEditing] = useState<{ slot: DaySlot; hour: number; minute: number }>({
    slot: 'wake',
    hour: 0,
    minute: 0,
  });
  const sheet = useRef<BottomSheetModal | null>(null);

  // Permission changes outside the app, so coming back from Android reads it again.
  useFocusEffect(
    useCallback(() => {
      void getNotificationPermission().then((granted) => {
        if (granted) {
          setDenied(false);
        } else if (settings.dayReminders) {
          setDenied(true);
        }
      });
    }, [settings.dayReminders]),
  );

  if (!diet || !plan || !userId) {
    return (
      <Screen title={strings.diet.reminders} above={<Back />}>
        {isLoading ? (
          <RemindersSkeleton />
        ) : diet ? (
          <Muted>{strings.diet.emptyBody}</Muted>
        ) : (
          <View className="gap-4">
            <Muted>{strings.diet.loadFailed}</Muted>
            <Button
              label={strings.common.tryAgain}
              variant="secondary"
              size="md"
              fullWidth={false}
              onPress={() => void refetch()}
            />
          </View>
        )}
      </Screen>
    );
  }

  const planned = scheduleOf(plan, diet.reminders);
  const schedule: Schedule = withWorkoutHour(planned, settings);
  const on = settings.dayReminders;
  const quiet = { fromHour: settings.quietFromHour, toHour: settings.quietToHour };

  const save = async (change: Partial<UserSettings>): Promise<boolean> => {
    const before = settings;
    setSettings({ ...settings, ...change });
    setSaveFailed(false);

    try {
      await saveSettings(userId, before, change);
      await refreshProfile();
      return true;
    } catch {
      setSettings(before);
      setSaveFailed(true);
      return false;
    }
  };

  const write = (slot: DaySlot, change: Partial<Reminder>) => {
    const next = { ...schedule[slot], ...change };
    // The workout is kept here too, so turning the reminders off keeps the hour chosen.
    writeReminder(userId, { slot, time: next.time, enabled: next.enabled });

    if (slot === 'workout' && on) {
      const { hour, minute } = partsOf(next.time);
      void save({ reminderHour: hour, reminderMinute: minute, reminderEnabled: next.enabled });
    }
  };

  const turn = async (next: boolean) => {
    if (!next) {
      const { workout } = schedule;
      if (await save({ dayReminders: false, reminderEnabled: false })) {
        writeReminder(userId, { slot: 'workout', ...workout });
      }
      return;
    }

    if (!(await requestNotificationPermission())) {
      setDenied(true);
      return;
    }

    setDenied(false);
    const { hour, minute } = partsOf(planned.workout.time);
    await save({
      dayReminders: true,
      reminderEnabled: planned.workout.enabled,
      reminderHour: hour,
      reminderMinute: minute,
    });
  };

  const row = (slot: DaySlot, index: number, caption?: string) => {
    const { time, enabled } = schedule[slot];
    const name = nameOf(slot);

    return (
      <View
        key={slot}
        className={`min-h-14 flex-row items-center gap-3 py-2 ${
          index > 0 ? 'border-t border-border' : ''
        }`}
      >
        <View className="flex-1">
          <Body>{name}</Body>
          {caption ? <Caption>{caption}</Caption> : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={fill(strings.diet.changeTime, name, time)}
          onPress={() => {
            setEditing({ slot, ...partsOf(time) });
            sheet.current?.present();
          }}
          className="min-h-11 min-w-[64px] items-center justify-center rounded-sm bg-background px-2 active:opacity-60"
        >
          <Body style={{ fontVariant: ['tabular-nums'] }}>{time}</Body>
        </Pressable>
        {on ? (
          <View accessibilityLabel={fill(strings.diet.remindersToggle, name)}>
            <Switch
              size="sm"
              checked={enabled}
              onCheckedChange={(checked) => write(slot, { enabled: checked })}
              theme={scheme}
            />
          </View>
        ) : null}
      </View>
    );
  };

  const workoutHint = !on
    ? undefined
    : isQuiet(settings.reminderHour, quiet)
      ? strings.diet.remindersQuiet
      : strings.diet.remindersWorkoutHint;

  return (
    <>
      <Screen title={strings.diet.reminders} above={<Back />}>
        <View className="min-h-14 flex-row items-center gap-3 rounded-lg bg-surface px-4 py-3">
          <View className="flex-1">
            <Body className="font-medium">{strings.diet.remindersMaster}</Body>
            <Caption>{strings.diet.remindersMasterHint}</Caption>
          </View>
          <View accessibilityLabel={strings.diet.remindersMaster}>
            <Switch
              size="sm"
              checked={on}
              onCheckedChange={(checked) => void turn(checked)}
              theme={scheme}
            />
          </View>
        </View>

        {saveFailed ? (
          <Caption className="text-danger">{strings.settings.saveFailed}</Caption>
        ) : null}

        {denied ? (
          <View className="gap-3">
            <Muted>{strings.diet.remindersDenied}</Muted>
            <Button
              label={strings.diet.remindersOpenSettings}
              variant="secondary"
              size="md"
              fullWidth={false}
              onPress={() => void Linking.openSettings()}
            />
          </View>
        ) : null}

        {on ? null : <Caption>{strings.diet.remindersOffHint}</Caption>}

        <View className="rounded-lg bg-surface px-4">
          {DAY.map((slot, index) => row(slot, index, slot === 'workout' ? workoutHint : undefined))}
        </View>

        <View className="rounded-lg bg-surface px-4">
          {row('shopping', 0, strings.diet.remindersShoppingHint)}
        </View>
      </Screen>

      <DietSheet ref={sheet}>
        <View className="gap-6 px-5 pt-3">
          <Headline>{nameOf(editing.slot)}</Headline>
          <View className="flex-row items-center gap-2">
            <Stepper
              size="lg"
              value={pad(editing.hour)}
              lessLabel={`${nameOf(editing.slot)}: ${strings.settings.hourLess}`}
              moreLabel={`${nameOf(editing.slot)}: ${strings.settings.hourMore}`}
              onLess={() => setEditing((now) => ({ ...now, hour: (now.hour + 23) % 24 }))}
              onMore={() => setEditing((now) => ({ ...now, hour: (now.hour + 1) % 24 }))}
            />
            <Headline importantForAccessibility="no" className="text-text-muted">
              :
            </Headline>
            <Stepper
              size="lg"
              value={pad(editing.minute)}
              lessLabel={`${nameOf(editing.slot)}: ${strings.settings.minuteLess}`}
              moreLabel={`${nameOf(editing.slot)}: ${strings.settings.minuteMore}`}
              onLess={() =>
                setEditing((now) => ({ ...now, minute: (now.minute + 60 - MINUTE_STEP) % 60 }))
              }
              onMore={() =>
                setEditing((now) => ({ ...now, minute: (now.minute + MINUTE_STEP) % 60 }))
              }
            />
          </View>
          <Button
            label={strings.diet.saveTime}
            onPress={() => {
              write(editing.slot, { time: clockOf(editing.hour, editing.minute) });
              sheet.current?.dismiss();
            }}
          />
        </View>
      </DietSheet>
    </>
  );
}
