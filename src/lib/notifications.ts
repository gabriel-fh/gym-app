/**
 * The rest alarm. It has to fire at the right second with the screen locked, so it
 * goes out as a scheduled notification on an alarm-clock alarm, not as a timer the
 * app keeps running.
 */
import * as Notifications from 'expo-notifications';
// Named imports: the enums reach the entry point through a re-export that the
// lint resolver cannot follow.
import { AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';
import { Platform } from 'react-native';

import { strings } from '@/strings';
import { brand } from '@/theme/tokens';

export const REST_CHANNEL_ID = 'rest-timer';

/** Category identifiers cannot carry `:` or `-`, or the actions never show up. */
export const REST_CATEGORY_ID = 'rest_timer';
export const REST_EXTEND_ACTION = 'rest_extend';
export const REST_EXTEND_SECONDS = 30;

export const REST_SOUNDS = {
  twoBeeps: 'rest_done.wav',
  soft: 'rest_done_soft.wav',
} as const;

export type RestSound = keyof typeof REST_SOUNDS;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/**
 * Android shows no permission prompt until a channel exists, so this runs before
 * asking. Importance max is what lets the alarm cut through with the screen locked.
 */
export async function ensureRestChannel(sound: RestSound = 'twoBeeps'): Promise<void> {
  if (Platform.OS !== 'android') {
    return;
  }

  await Notifications.setNotificationChannelAsync(REST_CHANNEL_ID, {
    name: strings.notifications.restChannel,
    description: strings.notifications.restChannelDescription,
    importance: AndroidImportance.MAX,
    sound: REST_SOUNDS[sound],
    vibrationPattern: [0, 400, 200, 400],
    enableVibrate: true,
    lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
    lightColor: brand.ember,
  });
}

/**
 * The one button the alarm carries: thirty seconds more, for the set that is not
 * going to happen yet. It opens the app on purpose. An action that stays in the
 * shade is dropped silently whenever the process was killed, and a button that
 * does nothing half the time is worse than a button that costs a screen.
 */
export async function ensureRestCategory(): Promise<void> {
  await Notifications.setNotificationCategoryAsync(REST_CATEGORY_ID, [
    { identifier: REST_EXTEND_ACTION, buttonTitle: strings.notifications.restExtend },
  ]);
}

export async function getNotificationPermission(): Promise<boolean> {
  const { granted } = await Notifications.getPermissionsAsync();
  return granted;
}

export async function requestNotificationPermission(): Promise<boolean> {
  await ensureRestChannel();
  const { granted } = await Notifications.requestPermissionsAsync();
  return granted;
}

/**
 * Exact alarms are what keep the rest timer honest. The app is installed by APK and
 * never goes to the Play Store, so USE_EXACT_ALARM applies and this is normally
 * granted at install time.
 */
export async function hasExactAlarmPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return true;
  }

  const { granted } = await Notifications.getExactAlarmPermissionsAsync();
  return granted;
}

export async function requestExactAlarmPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return true;
  }

  const { granted } = await Notifications.requestExactAlarmPermissionsAsync();
  return granted;
}

type ScheduleOptions = {
  at: Date;
  title: string;
  body: string;
  sound?: RestSound;
  /** Set only by the rest alarm: the test alarm has nothing to postpone. */
  category?: string;
  data?: Record<string, unknown>;
};

/** Returns the notification id, so the caller can cancel or reschedule it. */
export async function scheduleAlarm({
  at,
  title,
  body,
  sound = 'twoBeeps',
  category,
  data,
}: ScheduleOptions): Promise<string> {
  await ensureRestChannel(sound);

  if (category) {
    await ensureRestCategory();
  }

  return Notifications.scheduleNotificationAsync({
    content: {
      title,
      body,
      sound: REST_SOUNDS[sound],
      color: brand.ember,
      categoryIdentifier: category,
      data: data ?? {},
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: at,
      channelId: REST_CHANNEL_ID,
      // setAlarmClock, so battery optimization cannot defer it.
      delivery: 'alarmClock',
    },
  });
}

export async function cancelAlarm(id: string): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(id);
}

/**
 * The alarm I can hear for myself. A notification sound is silenced by silent mode
 * and by focus modes, so the only honest check is to fire one and listen.
 */
export async function scheduleTestAlarm(sound: RestSound = 'twoBeeps'): Promise<string> {
  return scheduleAlarm({
    at: new Date(Date.now() + 5000),
    title: strings.notifications.testTitle,
    body: strings.notifications.testBody,
    sound,
    data: { kind: 'test' },
  });
}
