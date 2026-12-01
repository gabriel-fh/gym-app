import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { Back } from '@/components/ui/back';
import { Screen } from '@/components/ui/screen';
import { Body, Caption, Label } from '@/components/ui/typography';
import { useSession } from '@/features/auth/session-provider';
import { AssessmentSkeleton } from '@/features/assessment/assessment-skeleton';
import { queueResult } from '@/features/assessment/persist';
import { useAssessment, type AssessmentItem } from '@/features/assessment/use-assessment';
import { formatClock, formatMinutes } from '@/lib/duration';
import { localDateToday } from '@/lib/local-date';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { typeScale } from '@/theme/tokens';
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

  return (
    <View className="flex-row items-center gap-3 py-1.5">
      <View className="min-w-0 flex-1 gap-0.5">
        <Body numberOfLines={2}>{item.label}</Body>
        {item.restAfterSeconds ? (
          <Caption>
            {strings.assessment.restAfter.replace('%s', restWords(item.restAfterSeconds))}
          </Caption>
        ) : null}
      </View>

      <TextInput
        value={value}
        // Written as it is typed, not on blur: leaving by the back gesture never blurs
        // a field on Android, and the last number measured is the one most easily lost.
        onChangeText={(text) => onChange(clean(text))}
        onBlur={onCommit}
        keyboardType="decimal-pad"
        returnKeyType="done"
        placeholder=""
        accessibilityLabel={item.label}
        style={{
          width: 76,
          height: 44,
          fontSize: typeScale.body.size,
          color: colors.text,
          textAlign: 'center',
          fontVariant: ['tabular-nums'],
        }}
        className="rounded-sm bg-background font-sans"
      />

      {/* A fixed width, so every field in the column starts at the same place. */}
      <View style={{ width: 34 }}>
        <Caption>{UNIT[item.unit] ?? item.unit}</Caption>
      </View>
    </View>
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

  if (assessment.isError && !data) {
    return (
      <Screen title={title} above={back}>
        <Caption>{strings.assessment.failed}</Caption>
      </Screen>
    );
  }

  if (!assessment.isLoading && !data) {
    return (
      <Screen title={title} above={back}>
        <Caption>{strings.assessment.missing}</Caption>
      </Screen>
    );
  }

  const shown = (item: AssessmentItem) =>
    draft[item.key] ?? (item.value === null ? '' : String(item.value));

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
              .replace('%s', String(data.done))
              .replace('%s', String(data.items.length))
          : undefined
      }
    >
      {assessment.isLoading && !data ? <AssessmentSkeleton /> : null}

      {data ? <Caption>{strings.assessment.hint}</Caption> : null}

      {data ? (
        <View className="gap-1 rounded-lg bg-surface px-4 py-2">
          {(data?.items ?? []).map((item) => (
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
      ) : null}

      {data?.rules ? (
        <View className="gap-2">
          <Label>{strings.assessment.rules}</Label>
          <Body>{data.rules}</Body>
        </View>
      ) : null}
    </Screen>
  );
}
