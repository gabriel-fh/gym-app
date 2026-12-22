import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { Caption, Label } from '@/components/ui/typography';
import { formatClock } from '@/lib/duration';
import { strings } from '@/strings';
import { typeScale } from '@/theme/tokens';

import { readHold } from './hold-timer';

type Props = {
  /** Wall-clock instant the hold began, in milliseconds. */
  startedAt: number;
  /** What the phase asked for, or null when the exercise is a hold to failure. */
  targetSeconds: number | null;
};

/**
 * The count of a set being held, read from the floor with the phone propped up: the
 * number in the display step, the target under it, and a buzz the moment the target
 * passes, because that is the instant the eyes are shut.
 */
export function HoldClock({ startedAt, targetSeconds }: Props) {
  const [now, setNow] = useState(() => Date.now());
  const buzzed = useRef(false);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);

  const { seconds, reached } = readHold(startedAt, now, targetSeconds);

  useEffect(() => {
    if (reached && !buzzed.current) {
      buzzed.current = true;
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => undefined,
      );
    }
  }, [reached]);

  return (
    <View className="items-center gap-1">
      <Label>{strings.session.hold}</Label>
      <Text
        accessibilityRole="timer"
        accessibilityLabel={`${strings.session.hold} ${formatClock(seconds)}`}
        style={{
          fontSize: typeScale.display.size,
          lineHeight: typeScale.display.lineHeight,
          letterSpacing: typeScale.display.tracking,
          fontVariant: ['tabular-nums'],
        }}
        className={`font-semibold ${reached ? 'text-accent' : 'text-text'}`}
      >
        {formatClock(seconds)}
      </Text>
      {reached ? (
        <Caption className="text-center">{strings.session.holdReached}</Caption>
      ) : targetSeconds ? (
        <Caption className="text-center">
          {strings.session.holdTarget.replace('%s', formatClock(targetSeconds))}
        </Caption>
      ) : null}
    </View>
  );
}
