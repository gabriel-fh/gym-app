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

/**
 * The channel the first builds used for every rest alarm. Android fixes a channel's sound
 * the first time it is created, so a choice made later never reached it; each sound now
 * has a channel of its own, and this one is only recognized, to be swept.
 */
const LEGACY_REST_CHANNEL_ID = 'rest-timer';

/** Category identifiers cannot carry `:` or `-`, or the actions never show up. */
export const REST_CATEGORY_ID = 'rest_timer';
export const REST_EXTEND_ACTION = 'rest_extend';
export const REST_EXTEND_SECONDS = 30;

export const REST_SOUNDS = {
  twoBeeps: 'rest_done.wav',
  soft: 'rest_done_soft.wav',
} as const;

export type RestSound = keyof typeof REST_SOUNDS;

export function restChannelId(sound: RestSound): string {
  return `${LEGACY_REST_CHANNEL_ID}-${sound}`;
}

const SOUND_NAMES: Record<RestSound, string> = {
  twoBeeps: strings.settings.restSoundTwoBeeps,
  soft: strings.settings.restSoundSoft,
};

function isRestChannel(channelId: string | undefined): boolean {
  return channelId !== undefined && channelId.startsWith(LEGACY_REST_CHANNEL_ID);
}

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

  await Notifications.setNotificationChannelAsync(restChannelId(sound), {
    name: `${strings.notifications.restChannel}: ${SOUND_NAMES[sound]}`,
    description: strings.notifications.restChannelDescription,
    importance: AndroidImportance.MAX,
    sound: REST_SOUNDS[sound],
    vibrationPattern: [0, 400, 200, 400],
    enableVibrate: true,
    lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
    lightColor: brand.ember,
  });

  if (!legacySwept) {
    legacySwept = true;
    try {
      await Notifications.deleteNotificationChannelAsync(LEGACY_REST_CHANNEL_ID);
    } catch {
      // Already gone, or never made on this phone.
    }
  }
}

let legacySwept = false;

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

/**
 * Android lets one channel be silenced while the app's others stay on. The rest alarm
 * rings on the channel of its sound, so that channel is the one asked about.
 */
export async function isRestChannelMuted(sound: RestSound): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return false;
  }

  const channel = await Notifications.getNotificationChannelAsync(restChannelId(sound));
  // Silent counts too: the notice still lands, but nothing rings with the phone in a pocket.
  return channel !== null && channel.importance < AndroidImportance.DEFAULT;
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
  /** Booking again under the same identifier replaces the alarm instead of adding one. */
  identifier?: string;
};

/** Returns the notification id, so the caller can cancel or reschedule it. */
export async function scheduleAlarm({
  at,
  title,
  body,
  sound = 'twoBeeps',
  category,
  data,
  identifier,
}: ScheduleOptions): Promise<string> {
  await ensureRestChannel(sound);

  if (category) {
    await ensureRestCategory();
  }

  return Notifications.scheduleNotificationAsync({
    identifier,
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
      channelId: restChannelId(sound),
      // setAlarmClock, so battery optimization cannot defer it.
      delivery: 'alarmClock',
    },
  });
}

export async function cancelAlarm(id: string): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(id);
}

/** Every rest alarm this build books starts with this. */
export const REST_ALARM_PREFIX = 'rest:';

/** The identifier a rest's alarm is booked under: the session and the rest's generation. */
export function restAlarmId(sessionId: string, restId: string): string {
  return `${REST_ALARM_PREFIX}${sessionId}:${restId}`;
}

/**
 * A rest alarm by this build or by an older one, which booked under a random id. The
 * test alarm shares the channel, so it is told apart by its data.
 */
function isRestAlarm(request: Notifications.NotificationRequest): boolean {
  if (request.identifier.startsWith(REST_ALARM_PREFIX)) return true;
  if (request.content.categoryIdentifier === REST_CATEGORY_ID) return true;

  const trigger = request.trigger as { channelId?: string } | null;
  return isRestChannel(trigger?.channelId) && request.content.data?.kind !== 'test';
}

/**
 * Cancels every rest alarm but the one still owed, and says whether that one is
 * scheduled. It asks Android rather than trusting a saved id, so it also finds an alarm
 * booked by a process that died before saving it. The owed alarm is asked for after
 * Android answers, so a rest that moved during the listing is judged by its new identity.
 */
export async function cancelRestAlarms(owed: () => string | null): Promise<boolean> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const keep = owed();

  await Promise.all(
    scheduled
      .filter((request) => isRestAlarm(request) && request.identifier !== keep)
      .map((request) => Notifications.cancelScheduledNotificationAsync(request.identifier)),
  );

  return keep !== null && scheduled.some((request) => request.identifier === keep);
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

export const REMINDER_CHANNEL_ID = 'reminders';
export const PROGRAM_CHANNEL_ID = 'program';
export const DAY_CHANNEL_ID = 'day';

/**
 * The nudge before the workout. It is not an alarm: default importance, the phone's
 * own sound, and nothing that cuts through a conversation.
 */
export async function ensureReminderChannel(): Promise<void> {
  if (Platform.OS !== 'android') {
    return;
  }

  await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL_ID, {
    name: strings.notifications.reminderChannel,
    description: strings.notifications.reminderChannelDescription,
    importance: AndroidImportance.DEFAULT,
    enableVibrate: true,
    lockscreenVisibility: AndroidNotificationVisibility.PRIVATE,
    lightColor: brand.ember,
  });
}

/** Meals, walk, sleep and shopping, on a channel apart so Android can silence it alone. */
export async function ensureDayChannel(): Promise<void> {
  if (Platform.OS !== 'android') {
    return;
  }

  await Notifications.setNotificationChannelAsync(DAY_CHANNEL_ID, {
    name: strings.notifications.dayChannel,
    description: strings.notifications.dayChannelDescription,
    importance: AndroidImportance.DEFAULT,
    enableVibrate: true,
    lockscreenVisibility: AndroidNotificationVisibility.PRIVATE,
    lightColor: brand.ember,
  });
}

/** A phase arriving is news, not an interruption. */
export async function ensureProgramChannel(): Promise<void> {
  if (Platform.OS !== 'android') {
    return;
  }

  await Notifications.setNotificationChannelAsync(PROGRAM_CHANNEL_ID, {
    name: strings.notifications.programChannel,
    description: strings.notifications.programChannelDescription,
    importance: AndroidImportance.DEFAULT,
    enableVibrate: false,
    lockscreenVisibility: AndroidNotificationVisibility.PRIVATE,
    lightColor: brand.ember,
  });
}

/** Everything this app ever posts, so Android has the channels before the first ask. */
export async function ensureChannels(): Promise<void> {
  await ensureRestChannel('twoBeeps');
  await ensureRestChannel('soft');
  await ensureReminderChannel();
  await ensureProgramChannel();
  await ensureDayChannel();
}

type ReminderOptions = {
  at: Date;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  /** The workout's own unless another is named. */
  channelId?: typeof REMINDER_CHANNEL_ID | typeof DAY_CHANNEL_ID;
};

/**
 * A reminder is scheduled as an ordinary notification, never as an alarm clock: the
 * phone may hold it back a few minutes and nothing is lost.
 */
export async function scheduleReminder({
  at,
  title,
  body,
  data,
  channelId = REMINDER_CHANNEL_ID,
}: ReminderOptions): Promise<string> {
  await (channelId === DAY_CHANNEL_ID ? ensureDayChannel() : ensureReminderChannel());

  return Notifications.scheduleNotificationAsync({
    content: { title, body, color: brand.ember, data: data ?? {} },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: at,
      channelId,
    },
  });
}

/** The notice that a phase is waiting, posted while the app is the one that saw it. */
export async function postProgramNotice(name: string): Promise<void> {
  await ensureProgramChannel();

  await Notifications.scheduleNotificationAsync({
    content: {
      title: strings.notifications.programTitle,
      body: strings.notifications.programBody.replace('%s', name),
      color: brand.ember,
      data: { kind: 'program' },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 1,
      channelId: PROGRAM_CHANNEL_ID,
      repeats: false,
    },
  });
}

/** Scheduled notifications of one channel, so a reschedule replaces instead of stacking. */
export async function cancelScheduled(channelId: string): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();

  await Promise.all(
    scheduled
      .filter((item) => {
        const trigger = item.trigger as { channelId?: string } | null;
        return trigger?.channelId === channelId;
      })
      .map((item) => Notifications.cancelScheduledNotificationAsync(item.identifier)),
  );
}
