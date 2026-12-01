import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useState } from 'react';
import { AppState, Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Caption, Label } from '@/components/ui/typography';
import { formatClock } from '@/lib/duration';
import {
  getNotificationPermission,
  hasExactAlarmPermission,
  isRestChannelMuted,
} from '@/lib/notifications';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { typeScale } from '@/theme/tokens';

import { read, type RestState } from './rest-timer';
import { useSessionStore } from './store';

type AlarmHealth = 'ok' | 'failed' | 'inexact' | 'blocked';

/**
 * Whether the end of this rest will reach me with the phone in my pocket. The count on
 * screen always works; the alarm can be missing for three reasons, and each one is
 * said, because a rest that ends in silence looks exactly like one that has not ended.
 */
function useAlarmHealth(): AlarmHealth {
  const failed = useSessionStore((state) => state.alarmFailed);
  const sound = useSessionStore((state) => state.sound);
  const [permissions, setPermissions] = useState({ notify: true, exact: true });

  useEffect(() => {
    let alive = true;

    const check = () => {
      void Promise.all([
        getNotificationPermission(),
        hasExactAlarmPermission(),
        isRestChannelMuted(sound),
      ])
        .then(([notify, exact, muted]) => {
          if (alive) {
            setPermissions({ notify: notify && !muted, exact });
          }
        })
        .catch(() => undefined);
    };

    check();
    // Coming back from the system settings is when a permission changes.
    const app = AppState.addEventListener('change', (status) => {
      if (status === 'active') {
        check();
      }
    });

    return () => {
      alive = false;
      app.remove();
    };
  }, [sound]);

  if (!permissions.notify) return 'blocked';
  if (failed) return 'failed';
  if (!permissions.exact) return 'inexact';
  return 'ok';
}

const ALARM_TEXT: Record<Exclude<AlarmHealth, 'ok'>, string> = {
  blocked: strings.session.alarmBlocked,
  failed: strings.session.alarmFailed,
  inexact: strings.session.alarmInexact,
};

type Props = {
  rest: RestState;
  /** What comes after the rest, so the next move is on the same screen as the count. */
  next: string | null;
  onExtend: () => void;
  onSkip: () => void;
  /** On a screen whose main move is another one, skipping is not painted as the main move. */
  quiet?: boolean;
};

/**
 * The rest, read from a bench a metre and a half away: the count in the display step,
 * which nothing else on the screen uses, and the two things a resting hand does, at the
 * full touch size. It replaces what it covers instead of sitting beside it, so the
 * screen holds one number at a time.
 */
export function RestPanel({ rest, next, onExtend, onSkip, quiet = false }: Props) {
  const colors = useThemeColors();
  const health = useAlarmHealth();
  const [now, setNow] = useState(() => Date.now());
  const running = rest.status === 'running';

  useEffect(() => {
    if (!running) {
      return;
    }

    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [running]);

  if (!running) {
    return null;
  }

  const seconds = read(rest, now).remainingSeconds;

  return (
    <View className="gap-4">
      <View className="items-center gap-1">
        <Label>{strings.session.rest}</Label>
        <Text
          accessibilityRole="timer"
          accessibilityLabel={`${strings.session.rest} ${formatClock(seconds)}`}
          style={{
            fontSize: typeScale.display.size,
            lineHeight: typeScale.display.lineHeight,
            letterSpacing: typeScale.display.tracking,
            fontVariant: ['tabular-nums'],
          }}
          className="font-semibold text-text"
        >
          {formatClock(seconds)}
        </Text>
        {next ? (
          <Caption numberOfLines={1} className="text-center">
            {strings.session.restNext.replace('%s', next)}
          </Caption>
        ) : null}
      </View>

      {health === 'ok' ? null : (
        <View className="flex-row items-start gap-2">
          <MaterialCommunityIcons
            name="bell-off-outline"
            size={18}
            color={health === 'inexact' ? colors.textMuted : colors.danger}
          />
          <Caption className={`flex-1 ${health === 'inexact' ? '' : 'text-danger'}`}>
            {ALARM_TEXT[health]}
          </Caption>
        </View>
      )}

      <View className="flex-row gap-3">
        <View className="flex-1">
          <Button
            label={strings.session.restExtend}
            variant="secondary"
            icon="timer-plus-outline"
            onPress={onExtend}
          />
        </View>
        <View className="flex-1">
          <Button
            label={strings.session.restSkipShort}
            variant={quiet ? 'secondary' : 'primary'}
            icon="skip-next"
            onPress={onSkip}
          />
        </View>
      </View>
    </View>
  );
}
