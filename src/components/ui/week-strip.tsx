import { View } from 'react-native';

import { SectionLabel } from './typography';

export type DayMark = 'done' | 'today' | 'planned' | 'rest' | 'missed';

type Props = {
  /** Seven marks, Monday first, matching the ISO weekday of the contract. */
  days: readonly DayMark[];
  label?: string;
};

const WEEKDAYS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'] as const;

/**
 * The week as a tally, the same gesture as the app mark: a stroke per day that
 * was earned, an ember stroke for the day being counted now. Shape and fill carry
 * the state, so none of it depends on color alone.
 */
export function WeekStrip({ days, label }: Props) {
  return (
    <View className="gap-3">
      {label ? <SectionLabel>{label}</SectionLabel> : null}
      <View className="flex-row justify-between">
        {days.slice(0, 7).map((mark, index) => (
          <View key={`${WEEKDAYS[index]}-${index}`} className="items-center gap-2">
            <View className="h-10 w-5 items-center justify-end">
              {mark === 'done' ? (
                <View className="h-10 w-[5px] rounded-[2px] bg-text" />
              ) : mark === 'today' ? (
                <View className="h-10 w-[5px] rounded-[2px] bg-accent" />
              ) : mark === 'missed' ? (
                <View className="h-10 w-[5px] rounded-[2px] border border-dashed border-text-muted" />
              ) : mark === 'planned' ? (
                <View className="h-10 w-[5px] rounded-[2px] border border-border bg-surface-muted" />
              ) : (
                <View className="h-[5px] w-[5px] rounded-full bg-border" />
              )}
            </View>
            <SectionLabel
              className={mark === 'today' ? 'text-text' : undefined}
              style={{ letterSpacing: 0 }}
            >
              {WEEKDAYS[index]}
            </SectionLabel>
          </View>
        ))}
      </View>
    </View>
  );
}
