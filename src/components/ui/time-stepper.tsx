import { Pressable, Text, View } from 'react-native';

import { minTouchTarget } from '@/theme/tokens';

type Props = {
  hour: number;
  minute: number;
  onChange: (next: { hour: number; minute: number }) => void;
  label: string;
};

const MINUTE_STEP = 15;

function pad(value: number): string {
  return value.toString().padStart(2, '0');
}

function Step({ sign, onPress, label }: { sign: string; onPress: () => void; label: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{ minHeight: minTouchTarget, minWidth: minTouchTarget }}
      className="items-center justify-center rounded-md border border-border bg-surface active:opacity-70"
    >
      <Text className="font-bold text-2xl text-text">{sign}</Text>
    </Pressable>
  );
}

/** Setting a time without the keyboard: two columns, big tabular digits. */
export function TimeStepper({ hour, minute, onChange, label }: Props) {
  return (
    <View accessibilityLabel={label} className="gap-4">
      <View className="flex-row items-center justify-center gap-5">
        <View className="items-center gap-3">
          <Step
            sign="+"
            label="Mais uma hora"
            onPress={() => onChange({ hour: (hour + 1) % 24, minute })}
          />
          <Text
            className="font-bold text-5xl text-text"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {pad(hour)}
          </Text>
          <Step
            sign="-"
            label="Menos uma hora"
            onPress={() => onChange({ hour: (hour + 23) % 24, minute })}
          />
        </View>

        <Text className="font-bold text-5xl text-text-muted">:</Text>

        <View className="items-center gap-3">
          <Step
            sign="+"
            label="Mais quinze minutos"
            onPress={() => onChange({ hour, minute: (minute + MINUTE_STEP) % 60 })}
          />
          <Text
            className="font-bold text-5xl text-text"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {pad(minute)}
          </Text>
          <Step
            sign="-"
            label="Menos quinze minutos"
            onPress={() => onChange({ hour, minute: (minute + 60 - MINUTE_STEP) % 60 })}
          />
        </View>
      </View>
    </View>
  );
}
