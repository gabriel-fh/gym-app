import { View } from 'react-native';

import { strings } from '@/strings';

import { StepButton } from './step-button';
import { Display } from './typography';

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

/** Setting a time without the keyboard: two columns, big tabular digits. */
export function TimeStepper({ hour, minute, onChange, label }: Props) {
  return (
    <View accessibilityLabel={label} className="gap-4">
      <View className="flex-row items-center justify-center gap-5">
        <View className="items-center gap-3">
          <StepButton
            icon="plus"
            label={`${label}: ${strings.settings.hourMore}`}
            onPress={() => onChange({ hour: (hour + 1) % 24, minute })}
          />
          <Display>{pad(hour)}</Display>
          <StepButton
            icon="minus"
            label={`${label}: ${strings.settings.hourLess}`}
            onPress={() => onChange({ hour: (hour + 23) % 24, minute })}
          />
        </View>

        <Display className="text-text-muted">:</Display>

        <View className="items-center gap-3">
          <StepButton
            icon="plus"
            label={`${label}: ${strings.settings.minuteMore}`}
            onPress={() => onChange({ hour, minute: (minute + MINUTE_STEP) % 60 })}
          />
          <Display>{pad(minute)}</Display>
          <StepButton
            icon="minus"
            label={`${label}: ${strings.settings.minuteLess}`}
            onPress={() => onChange({ hour, minute: (minute + 60 - MINUTE_STEP) % 60 })}
          />
        </View>
      </View>
    </View>
  );
}
