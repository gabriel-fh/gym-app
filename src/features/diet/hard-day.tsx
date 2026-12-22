import { Linking, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Tick } from '@/components/ui/tick';
import { Body, Headline, Muted } from '@/components/ui/typography';
import type { LocalDate } from '@/lib/local-date';
import { strings } from '@/strings';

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
  const toggle = (thing: SmallThing) =>
    writeHardDay(userId, {
      date: today,
      done: day.done.includes(thing)
        ? day.done.filter((other) => other !== thing)
        : [...day.done, thing],
      cancelledAt: null,
    });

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

      <View className="rounded-lg bg-surface pl-4 pr-1.5">
        {SMALL_THINGS.map((thing, index) => (
          <View
            key={thing}
            className={`min-h-16 flex-row items-center gap-3 ${
              index > 0 ? 'border-t border-border' : ''
            }`}
          >
            <Body className="flex-1 text-lg">{strings.diet.hard.things[thing]}</Body>
            <Tick
              checked={day.done.includes(thing)}
              label={strings.diet.hard.things[thing]}
              onPress={() => toggle(thing)}
            />
          </View>
        ))}
      </View>

      <View className="gap-3">
        <Body>{strings.diet.hard.support}</Body>
        <Button
          label={strings.diet.hard.call}
          icon="phone"
          variant="secondary"
          onPress={() => void Linking.openURL(SUPPORT_LINE)}
        />
      </View>

      <Button
        label={strings.diet.hard.back}
        variant="ghost"
        size="md"
        onPress={() =>
          writeHardDay(userId, {
            date: today,
            done: day.done,
            cancelledAt: new Date().toISOString(),
          })
        }
      />
    </View>
  );
}
