import { Linking, Pressable, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { TextAction } from '@/components/ui/text-action';
import { Body, Headline, Muted } from '@/components/ui/typography';
import { haptics } from '@/lib/haptics';
import type { LocalDate } from '@/lib/local-date';
import { strings } from '@/strings';

import { CheckBox } from './check-box';
import { writeHardDay } from './persist';
import { SMALL_THINGS, type SmallThing } from './schema';
import type { HardDayLog } from './use-diet';
import { fill } from './words';

/** CVV, the Brazilian line for emotional support: free, at any hour. */
const SUPPORT_LINE = 'tel:188';

type Props = {
  userId: string;
  day: HardDayLog;
  today: LocalDate;
  /** The letter of the workout that moves to tomorrow, when one was waiting. */
  moved: string | null;
};

/**
 * Three small things in place of the plan. It asks for no reason, tells nobody and keeps
 * nothing but what was ticked.
 */
export function HardDay({ userId, day, today, moved }: Props) {
  const toggle = (thing: SmallThing) => {
    haptics.mark(!day.done.includes(thing));
    writeHardDay(userId, {
      date: today,
      done: day.done.includes(thing)
        ? day.done.filter((other) => other !== thing)
        : [...day.done, thing],
      cancelledAt: null,
    });
  };

  return (
    <View className="gap-6">
      <View className="gap-1">
        <Headline>{strings.diet.hard.title}</Headline>
        <Muted>
          {[
            strings.diet.hard.counts,
            moved ? fill(strings.diet.hard.moved, moved) : null,
            strings.diet.hard.silent,
          ]
            .filter(Boolean)
            .join(' ')}
        </Muted>
      </View>

      <View className="rounded-lg bg-surface">
        {SMALL_THINGS.map((thing, index) => {
          const done = day.done.includes(thing);

          return (
            <View key={thing}>
              {index > 0 ? <View className="mx-4 h-px bg-border" /> : null}
              <Pressable
                accessible={false}
                focusable={false}
                onPress={() => toggle(thing)}
                className="min-h-16 flex-row items-center pl-4 active:opacity-70"
              >
                <Body
                  importantForAccessibility="no"
                  className={`flex-1 py-2 ${done ? 'text-text-muted' : 'font-medium'}`}
                >
                  {strings.diet.hard.things[thing]}
                </Body>
                <CheckBox
                  checked={done}
                  label={strings.diet.hard.things[thing]}
                  onPress={() => toggle(thing)}
                />
              </Pressable>
            </View>
          );
        })}
      </View>

      <View className="gap-3.5 rounded-lg bg-surface p-4">
        <Body>{strings.diet.hard.support}</Body>
        <View className="flex-row justify-end">
          <Button
            label={strings.diet.hard.call}
            variant="secondary"
            size="md"
            fullWidth={false}
            onPress={() => void Linking.openURL(SUPPORT_LINE)}
          />
        </View>
      </View>

      <View className="flex-row">
        <TextAction
          label={strings.diet.hard.back}
          onPress={() =>
            writeHardDay(userId, {
              date: today,
              done: day.done,
              cancelledAt: new Date().toISOString(),
            })
          }
        />
      </View>
    </View>
  );
}
