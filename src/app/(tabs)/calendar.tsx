import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { Caption, Headline } from '@/components/ui/typography';
import { useSession } from '@/features/auth/session-provider';
import { MonthGrid } from '@/features/calendar/month-grid';
import { useMonth } from '@/features/calendar/use-month';
import { addMonths, fromLocalDate, localDateToday, startOfMonth } from '@/lib/local-date';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { typeScale } from '@/theme/tokens';

/** One mark beside its name, so the grid can be read without learning it first. */
function Key({ mark, label }: { mark: React.ReactNode; label: string }) {
  return (
    <View className="flex-row items-center gap-2">
      {mark}
      <Caption>{label}</Caption>
    </View>
  );
}

const KEY_MARK = 16;

function Block({ className }: { className: string }) {
  return (
    <View style={{ width: KEY_MARK, height: KEY_MARK, borderRadius: 4 }} className={className} />
  );
}

export default function CalendarScreen() {
  const { session } = useSession();
  const colors = useThemeColors();
  const [anchor, setAnchor] = useState(() => startOfMonth(localDateToday()));

  const month = useMonth(session?.user.id, anchor);
  const title = format(fromLocalDate(anchor), "MMMM 'de' yyyy", { locale: ptBR });

  const step = (months: number) => setAnchor((current) => addMonths(current, months));

  return (
    <Screen title={strings.tabs.calendar}>
      <View className="gap-4">
        <View className="flex-row items-center justify-between gap-3">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={strings.calendar.previous}
            onPress={() => step(-1)}
            className="-ml-2 h-11 w-11 items-center justify-center rounded-md active:opacity-60"
          >
            <MaterialCommunityIcons name="chevron-left" size={26} color={colors.text} />
          </Pressable>

          <View className="flex-1 items-center gap-0.5">
            <Headline numberOfLines={1}>
              {title.charAt(0).toUpperCase() + title.slice(1)}
            </Headline>
            {month.data ? (
              <Text
                style={{ fontSize: typeScale.caption.size, fontVariant: ['tabular-nums'] }}
                className="font-sans text-text-muted"
              >
                {strings.calendar.monthCount
                  .replace('%s', String(month.data.done))
                  .replace('%s', String(month.data.planned))}
              </Text>
            ) : null}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={strings.calendar.next}
            onPress={() => step(1)}
            className="-mr-2 h-11 w-11 items-center justify-center rounded-md active:opacity-60"
          >
            <MaterialCommunityIcons name="chevron-right" size={26} color={colors.text} />
          </Pressable>
        </View>

        {month.isLoading ? (
          <View className="h-80 rounded-lg bg-surface" />
        ) : month.data && month.data.planned === 0 && month.data.done === 0 ? (
          <EmptyState
            title={strings.calendar.emptyTitle}
            body={strings.calendar.emptyBody}
            items={[]}
          />
        ) : (
          <MonthGrid days={month.data?.days ?? []} onPick={() => {}} />
        )}
      </View>

      <View className="gap-3 rounded-lg bg-surface p-4">
        <Caption>{strings.calendar.legend}</Caption>

        <View style={{ columnGap: 18, rowGap: 10 }} className="flex-row flex-wrap">
          <Key mark={<Block className="bg-text" />} label={strings.calendar.done} />
          <Key
            mark={
              <View
                style={{ width: KEY_MARK, height: KEY_MARK, borderRadius: 4 }}
                className="bg-text"
              >
                <View
                  style={{
                    position: 'absolute',
                    top: -1,
                    right: -1,
                    width: 7,
                    height: 7,
                    borderBottomLeftRadius: 4,
                  }}
                  className="bg-surface"
                />
              </View>
            }
            label={strings.calendar.partial}
          />
          <Key mark={<Block className="border border-text-muted" />} label={strings.calendar.missed} />
          <Key mark={<Block className="bg-surface-muted" />} label={strings.calendar.planned} />
          <Key
            mark={
              <View
                style={{ width: KEY_MARK, height: KEY_MARK }}
                className="items-center justify-center"
              >
                <View style={{ width: 6, height: 6, borderRadius: 3 }} className="bg-text-muted" />
              </View>
            }
            label={strings.calendar.rest}
          />
        </View>
      </View>
    </Screen>
  );
}
