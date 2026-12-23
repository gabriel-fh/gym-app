import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { format } from 'date-fns';
import { Pressable, View } from 'react-native';

import { Skeleton } from '@/components/ui/skeleton';
import { Body, Caption, Label, Muted } from '@/components/ui/typography';
import type { Outing } from '@/features/progress/history';
import { fromLocalDate } from '@/lib/local-date';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

import type { SessionExercise, SetLog } from './model';
import { loggedText, setRows, sideText, type SetRow } from './set-rows';

type Props = {
  exercise: SessionExercise;
  last: Outing | null;
  /** Last time is still on its way: its column holds the place, and only its column. */
  waiting: boolean;
  /** The footer is about to log a set, so its line is marked. */
  logging: boolean;
  onEdit: (set: SetLog) => void;
};

const TABULAR = { fontVariant: ['tabular-nums' as const] };
const LAST_WIDTH = 106;

/** Today against last time, set by set: the one comparison the exercise is opened for. */
export function SetTable({ exercise, last, waiting, logging, onEdit }: Props) {
  const colors = useThemeColors();
  const rows = setRows(exercise, last, logging);
  const compares = waiting || last !== null;

  const cells = (row: SetRow) => (
    <>
      <Muted style={TABULAR} className={`w-5 ${row.next ? 'font-semibold text-text' : ''}`}>
        {row.setNumber}
      </Muted>

      <View className="min-w-0 flex-1">
        {row.set ? (
          <>
            <Body style={TABULAR} className="font-medium">
              {loggedText(row.set)}
            </Body>
            <Caption style={TABULAR}>
              {new Date(row.set.completedAt).toLocaleTimeString('pt-BR', {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </Caption>
          </>
        ) : row.side ? (
          <Muted className={row.next ? 'text-text' : ''}>{sideText(row.side)}</Muted>
        ) : null}
      </View>

      {compares ? (
        <View style={{ width: LAST_WIDTH }}>
          {waiting ? (
            <Skeleton width={56} height={14} tone={row.next ? 'surface' : 'muted'} />
          ) : row.last ? (
            <Muted style={TABULAR} className={row.next ? 'font-semibold text-text' : ''}>
              {row.last}
            </Muted>
          ) : null}
        </View>
      ) : null}

      <View className="w-[18px]">
        {row.set ? (
          <MaterialCommunityIcons name="pencil-outline" size={18} color={colors.textMuted} />
        ) : null}
      </View>
    </>
  );

  const spoken = (row: SetRow) =>
    [
      row.set
        ? `${strings.session.editSet} ${row.setNumber}`
        : strings.session.setOpen.replace('%s', String(row.setNumber)),
      row.set ? loggedText(row.set) : row.side ? sideText(row.side) : null,
      row.last ? `${strings.session.lastTime.toLowerCase()} ${row.last}` : null,
    ]
      .filter(Boolean)
      .join(', ');

  return (
    <View className="rounded-lg bg-surface px-2 pb-2 pt-3">
      <View className="flex-row items-end gap-2.5 px-2 pb-1">
        <View className="w-5" />
        <Label className="flex-1">{strings.session.todaySets}</Label>
        {compares ? (
          <Label style={[TABULAR, { width: LAST_WIDTH }]}>
            {last
              ? strings.movement.lastTime.replace('%s', format(fromLocalDate(last.date), 'dd/MM'))
              : strings.session.lastTime}
          </Label>
        ) : null}
        <View className="w-[18px]" />
      </View>

      {rows.length === 0 ? (
        <Caption className="px-2 py-3">{strings.session.noSets}</Caption>
      ) : (
        rows.map((row) => {
          const { set } = row;

          return set ? (
            <Pressable
              key={row.key}
              accessibilityRole="button"
              accessibilityLabel={spoken(row)}
              onPress={() => onEdit(set)}
              className="min-h-[56px] flex-row items-center gap-2.5 rounded-sm px-2 py-1 active:opacity-60"
            >
              {cells(row)}
            </Pressable>
          ) : (
            <View
              key={row.key}
              accessible
              accessibilityLabel={spoken(row)}
              className={`min-h-[44px] flex-row items-center gap-2.5 rounded-sm px-2 py-1 ${
                row.next ? 'bg-surface-muted' : ''
              }`}
            >
              {cells(row)}
            </View>
          );
        })
      )}
    </View>
  );
}
