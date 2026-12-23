import { useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { Back } from '@/components/ui/back';
import { Screen } from '@/components/ui/screen';
import { TextAction } from '@/components/ui/text-action';
import { Body, Caption, Headline, Label } from '@/components/ui/typography';
import { useSession } from '@/features/auth/session-provider';
import { AssessmentSkeleton } from '@/features/assessment/assessment-skeleton';
import { groupByRest, splitLabel } from '@/features/assessment/groups';
import { queueResult } from '@/features/assessment/persist';
import { useAssessment, type AssessmentItem } from '@/features/assessment/use-assessment';
import { formatClock, formatMinutes } from '@/lib/duration';
import { isWaiting } from '@/lib/is-waiting';
import { localDateToday } from '@/lib/local-date';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { fontFamily, typeScale } from '@/theme/tokens';
import type { Enums } from '@/types/database';

const UNIT: Record<string, string> = {
  reps: strings.assessment.unitReps,
  seconds: strings.assessment.unitSeconds,
  kg: strings.assessment.unitKg,
};

/** A rest read from across the room: whole minutes in words, anything else as a clock. */
function restWords(seconds: number): string {
  return seconds % 60 === 0 ? formatMinutes(seconds / 60) : formatClock(seconds);
}

/** Only the digits, and only one decimal point: the column holds two decimals. */
function clean(text: string): string {
  const digits = text.replace(/[^0-9.,]/g, '').replace(',', '.');
  const [whole, ...rest] = digits.split('.');
  return rest.length > 0 ? `${whole}.${rest.join('').slice(0, 2)}` : whole;
}

function Row({
  item,
  value,
  onChange,
  onCommit,
}: {
  item: AssessmentItem;
  value: string;
  onChange: (text: string) => void;
  onCommit: () => void;
}) {
  const colors = useThemeColors();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  const { name, detail } = splitLabel(item.label);
  const unit = UNIT[item.unit] ?? item.unit;

  return (
    // The whole line opens the keyboard; a screen reader goes straight to the field.
    <Pressable
      accessible={false}
      onPress={() => input.current?.focus()}
      className="min-h-16 flex-row items-center gap-3 py-2"
    >
      <View className="min-w-0 flex-1">
        <Body>{name}</Body>
        {detail ? <Caption>{detail}</Caption> : null}
      </View>

      <View
        className={`h-12 w-28 flex-row items-center gap-1.5 rounded-sm border-2 bg-surface-muted pr-3 ${
          focused ? 'border-text' : 'border-transparent'
        }`}
      >
        <TextInput
          ref={input}
          // Kept with a point, the way it is parsed, and written with the comma it is read with.
          value={value.replace('.', ',')}
          // Written as it is typed, not on blur: leaving by the back gesture never blurs
          // a field on Android, and the last number measured is the one most easily lost.
          onChangeText={(text) => onChange(clean(text))}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            onCommit();
          }}
          keyboardType="decimal-pad"
          returnKeyType="done"
          accessibilityLabel={`${item.label}, ${unit}`}
          style={{
            flex: 1,
            minWidth: 0,
            height: '100%',
            paddingVertical: 0,
            paddingLeft: 6,
            paddingRight: 0,
            color: colors.text,
            textAlign: 'right',
            fontFamily: fontFamily.semibold,
            fontSize: typeScale.headline.size,
            letterSpacing: typeScale.headline.tracking,
            fontVariant: ['tabular-nums'],
          }}
        />
        {/* A floor for the width, so the numbers of a block end on the same line. */}
        <Caption className="min-w-[28px] text-right">{unit}</Caption>
      </View>
    </Pressable>
  );
}

/**
 * The measurements that open and close a phase. It is its own screen, not a sheet:
 * ten maximum tests with a rest between them is a sitting of its own, and typing is
 * allowed here in a way it never is between sets.
 */
export default function AssessmentScreen() {
  const { kind, program } = useLocalSearchParams<{ kind: string; program?: string }>();
  const { session } = useSession();

  const which = (kind === 'final' ? 'final' : 'initial') as Enums<'assessment_kind'>;
  const assessment = useAssessment(session?.user.id, program ?? null, which);

  const [draft, setDraft] = useState<Record<string, string>>({});
  // The version under each field when typing in it began: the edit is made on that value.
  const [bases, setBases] = useState<Record<string, number | null>>({});

  const data = assessment.data;
  const title = which === 'final' ? strings.assessment.final : strings.assessment.initial;

  const back = <Back />;

  // With no phase to ask about the query never runs, and waiting on it would never end.
  const waiting = Boolean(program) && isWaiting(assessment);

  if (!data && !waiting) {
    const missing = !program || data === null;

    return (
      <Screen title={title} above={back}>
        <View className="items-start">
          <Caption>{missing ? strings.assessment.missing : strings.assessment.failed}</Caption>
          {missing ? null : (
            <TextAction label={strings.common.tryAgain} onPress={() => void assessment.refetch()} />
          )}
        </View>
      </Screen>
    );
  }

  const shown = (item: AssessmentItem) =>
    draft[item.key] ?? (item.value === null ? '' : String(item.value));
  // Counted off the fields: what is typed is saved as it is typed.
  const done = data ? data.items.filter((item) => shown(item).trim() !== '').length : 0;

  const commit = (item: AssessmentItem, typed?: string) => {
    if (!session || !data) {
      return;
    }

    const text = (typed ?? shown(item)).trim();
    const parsed = text === '' ? null : Number(text);

    if (parsed !== null && !Number.isFinite(parsed)) {
      return;
    }

    // Touching a field and leaving it empty is not an answer, so it writes no row.
    // Clearing one that had a number is, and that one goes through as null.
    if (parsed === null && item.value === null) {
      return;
    }

    queueResult({
      userId: session.user.id,
      programId: data.programId,
      kind: data.kind,
      itemKey: item.key,
      unit: item.unit,
      value: parsed,
      date: localDateToday(),
      shown: item.key in bases ? bases[item.key] : item.version,
    });
  };

  return (
    <Screen
      above={back}
      title={title}
      subtitle={
        data
          ? strings.assessment.progress
              .replace('%s', String(done))
              .replace('%s', String(data.items.length))
          : ' '
      }
    >
      {data ? null : <AssessmentSkeleton />}

      {data?.rules ? (
        <View className="gap-1">
          <Headline accessibilityRole="header">{strings.assessment.rules}</Headline>
          <Body>{data.rules}</Body>
        </View>
      ) : null}

      {data ? (
        <View className="gap-2.5">
          <Caption>{strings.assessment.hint}</Caption>

          <View className="gap-5">
            {groupByRest(data.items).map((group) => (
              <View key={group.items[0].key} className="gap-2">
                {group.restAfterSeconds ? (
                  <Label>
                    {(group.items.length > 1
                      ? strings.assessment.restAfterEach
                      : strings.assessment.restAfter
                    ).replace('%s', restWords(group.restAfterSeconds))}
                  </Label>
                ) : null}

                <View className="rounded-lg bg-surface px-4 py-1">
                  {group.items.map((item) => (
                    <Row
                      key={item.key}
                      item={item}
                      value={shown(item)}
                      onChange={(text) => {
                        setDraft((current) => ({ ...current, [item.key]: text }));
                        setBases((current) =>
                          item.key in current ? current : { ...current, [item.key]: item.version },
                        );
                        commit(item, text);
                      }}
                      onCommit={() => commit(item)}
                    />
                  ))}
                </View>
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </Screen>
  );
}
