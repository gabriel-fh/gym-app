import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Caption, Label } from '@/components/ui/typography';
import { strings } from '@/strings';
import { typeScale } from '@/theme/tokens';

import { ADJUST_STEP_SECONDS, formatClock, read, type RestState } from './rest-timer';

type Props = {
  rest: RestState;
  /** What the next press of "Série feita" will record, written out. */
  upNext: string | null;
  onAdjust: (deltaSeconds: number) => void;
  onSkip: () => void;
};

/** A tick a second is enough for a clock that only ever shows whole seconds. */
function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!active) {
      return;
    }

    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [active]);

  return now;
}

function Adjust({ delta, onPress }: { delta: number; onPress: () => void }) {
  const sign = delta > 0 ? '+' : '';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${sign}${delta} segundos`}
      onPress={onPress}
      className="min-h-[56px] flex-1 items-center justify-center rounded-md bg-surface-muted active:opacity-70"
    >
      <Text
        style={{ fontSize: typeScale.headline.size, fontVariant: ['tabular-nums'] }}
        className="font-semibold text-text"
      >
        {`${sign}${delta} s`}
      </Text>
    </Pressable>
  );
}

/**
 * The rest, as the only thing on the screen while it runs. The count is read from the
 * floor at a metre and a half, so it takes the display step and nothing competes with
 * it. Once it reaches zero it counts upward instead of stopping: how far past the rest
 * I went is information.
 */
export function RestPanel({ rest, upNext, onAdjust, onSkip }: Props) {
  const now = useNow(rest.status === 'running');
  const reading = read(rest, now);

  if (rest.status !== 'running') {
    return null;
  }

  const over = reading.overrunSeconds > 0;

  return (
    <View className="gap-6 rounded-lg bg-surface p-5">
      <View className="items-center gap-1">
        <Label>{over ? strings.session.restOver : strings.session.rest}</Label>

        <Text
          accessibilityLabel={`${strings.session.rest} ${formatClock(
            over ? reading.overrunSeconds : reading.remainingSeconds,
          )}`}
          style={{
            fontSize: 84,
            lineHeight: 88,
            letterSpacing: -3.4,
            fontVariant: ['tabular-nums'],
          }}
          className={`font-bold ${over ? 'text-accent' : 'text-text'}`}
        >
          {formatClock(over ? reading.overrunSeconds : reading.remainingSeconds)}
        </Text>

        {upNext ? <Caption className="text-center">{upNext}</Caption> : null}
      </View>

      <View className="flex-row gap-3">
        <Adjust delta={-ADJUST_STEP_SECONDS} onPress={() => onAdjust(-ADJUST_STEP_SECONDS)} />
        <Adjust delta={ADJUST_STEP_SECONDS} onPress={() => onAdjust(ADJUST_STEP_SECONDS)} />
      </View>

      <Button
        label={strings.session.restSkip}
        variant="secondary"
        size="md"
        icon="skip-next"
        onPress={onSkip}
      />
    </View>
  );
}
