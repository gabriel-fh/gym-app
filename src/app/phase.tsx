import { useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, TextInput, View } from 'react-native';

import { Back } from '@/components/ui/back';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { Body, Caption, Label } from '@/components/ui/typography';
import { useSession } from '@/features/auth/session-provider';
import { ClosingError, closePhase } from '@/features/phase/closing';
import { weeksWord } from '@/features/phase/label';
import { shiftEffect, shiftFor } from '@/features/phase/model';
import { adherenceOf, deltaOf, type PhaseReport } from '@/features/phase/report';
import { askReview } from '@/features/phase/review';
import { queueNote } from '@/features/phase/persist';
import { usePhase } from '@/features/phase/use-phase';
import { useNotes } from '@/features/phase/use-notes';
import { useSync } from '@/lib/sync';
import { formatMinutes } from '@/lib/duration';
import { recordError } from '@/lib/error-reporting';
import { addDays, daysBetween, fromLocalDate, localDateToday } from '@/lib/local-date';
import { PhaseSkeleton } from '@/features/phase/phase-skeleton';
import { supabase } from '@/lib/supabase';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { radius, typeScale } from '@/theme/tokens';

/** One week of the phase: what it asks, and whether it is the week being lived. */
function WeekRow({
  number,
  sets,
  label,
  current,
}: {
  number: number;
  sets: number;
  label: string | null;
  current: boolean;
}) {
  const colors = useThemeColors();

  return (
    <View className="flex-row items-center gap-3 py-2">
      <View
        className="size-2 rounded-full"
        style={{ backgroundColor: current ? colors.accentFill : colors.border }}
      />

      <Body className={current ? 'font-bold text-text' : 'text-text-muted'}>
        {strings.phase.week.replace('%s', String(number))}
      </Body>

      {label ? <Caption>{label}</Caption> : null}

      <View className="flex-1" />

      <Caption
        className={current ? 'font-bold text-text' : undefined}
        style={{ fontVariant: ['tabular-nums'] }}
      >
        {strings.phase.sets.replace('%s', String(sets))}
      </Caption>
    </View>
  );
}

/**
 * The phase diary. One field and a list: what is written stays with the phase, so a
 * later read of it has the weeks and the words side by side.
 */
function Diary({ programId }: { programId: string }) {
  const { session } = useSession();
  const colors = useThemeColors();
  const client = useQueryClient();
  const notes = useNotes(programId);
  const sync = useSync();

  const [text, setText] = useState('');

  const save = async () => {
    const trimmed = text.trim();

    if (!trimmed || !session) {
      return;
    }

    queueNote({
      userId: session.user.id,
      programId,
      date: localDateToday(),
      text: trimmed,
    });

    setText('');
    await sync.flush();
    await client.invalidateQueries({ queryKey: ['phase-notes', programId] });
  };

  return (
    <View className="gap-3 rounded-lg bg-surface p-4">
      <View className="gap-0.5">
        <Label>{strings.phase.diary}</Label>
        <Caption>{strings.phase.diaryHint}</Caption>
      </View>

      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={strings.phase.diaryPlaceholder}
        placeholderTextColor={colors.textMuted}
        accessibilityLabel={strings.phase.diary}
        multiline
        style={{
          minHeight: 72,
          padding: 14,
          borderRadius: radius.sm,
          backgroundColor: colors.surfaceMuted,
          color: colors.text,
          fontSize: typeScale.body.size,
        }}
      />

      <Button
        label={strings.phase.diarySave}
        variant="secondary"
        size="md"
        onPress={save}
        disabled={text.trim().length === 0}
      />

      {(notes.data ?? []).length === 0 ? (
        <Caption>{strings.phase.diaryEmpty}</Caption>
      ) : (
        <View className="gap-3">
          {(notes.data ?? []).map((note) => (
            <View key={note.id} className="gap-0.5">
              <Caption style={{ fontVariant: ['tabular-nums'] }}>
                {format(fromLocalDate(note.date), 'dd/MM')}
              </Caption>
              <Body>{note.text}</Body>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

/** One line of the report: a name on the left, the number on the right. */
function Line({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row items-baseline justify-between gap-4 py-1">
      <Caption className="flex-1">{label}</Caption>
      <Body className="font-medium" style={{ fontVariant: ['tabular-nums'] }}>
        {value}
      </Body>
    </View>
  );
}

/** The phase as it was closed: the numbers, and what was written about them. */
function Report({ report }: { report: PhaseReport }) {
  const percent = Math.round(adherenceOf(report) * 100);

  return (
    <View className="gap-2 rounded-lg bg-surface p-4">
      <View className="gap-0.5">
        <Label>{strings.phase.report}</Label>
        <Caption>
          {strings.phase.reportClosedOn.replace(
            '%s',
            format(fromLocalDate(report.closedOn), 'dd/MM/yyyy'),
          )}
        </Caption>
      </View>

      <Line
        label={strings.phase.reportWorkouts}
        value={strings.phase.reportWorkoutsValue
          .replace('%s', String(report.workouts.done))
          .replace('%s', String(report.workouts.planned))}
      />
      {report.workouts.recovered ? (
        <Line label={strings.phase.reportRecovered} value={String(report.workouts.recovered)} />
      ) : null}
      {report.workouts.owed ? (
        <Line label={strings.phase.reportOwed} value={String(report.workouts.owed)} />
      ) : null}
      <Line label={strings.phase.reportAdherence} value={`${percent}%`} />
      <Line label={strings.phase.reportVolume} value={String(report.volume.sets)} />
      <Line label={strings.phase.reportReps} value={String(report.volume.reps)} />
      {report.volume.seconds > 0 ? (
        <Line
          label={strings.phase.reportSeconds}
          value={formatMinutes(Math.round(report.volume.seconds / 60))}
        />
      ) : null}
      {report.weight ? (
        <Line
          label={strings.phase.reportWeight}
          value={strings.phase.reportWeightValue
            .replace('%s', report.weight.first.toFixed(1))
            .replace('%s', report.weight.last.toFixed(1))}
        />
      ) : null}
      <Line
        label={strings.phase.reportIssues}
        value={String(Object.values(report.issues).reduce((total, count) => total + count, 0))}
      />

      {report.assessment.length > 0 ? (
        <View className="gap-1 pt-2">
          <Label>{strings.phase.reportAssessment}</Label>
          {report.assessment.map((item) => {
            const delta = deltaOf(item);

            return (
              <Line
                key={item.key}
                label={item.label}
                value={
                  delta === null
                    ? strings.phase.reportNoFinal
                    : `${item.initial} para ${item.final} ${item.unit}`
                }
              />
            );
          })}
        </View>
      ) : null}

      {report.comments ? (
        <View className="gap-1 pt-2">
          <Label>{strings.phase.reportComments}</Label>
          <Body>{report.comments}</Body>
        </View>
      ) : null}
    </View>
  );
}

/**
 * The close of the phase, without the coach: the final assessment, a comment, and a
 * report the app works out from what was logged.
 */
function Closing({
  phase,
}: {
  phase: {
    id: string;
    number: number;
    name: string;
    startsOn: string;
    endsOn: string;
    weeks: number;
    finalDone: number;
    finalTotal: number;
  };
}) {
  const client = useQueryClient();
  const [comments, setComments] = useState('');
  const [closing, setClosing] = useState(false);
  const colors = useThemeColors();

  const close = () => {
    Alert.alert(strings.phase.close, strings.phase.closeConfirm, [
      { text: strings.phase.cancel, style: 'cancel' },
      {
        text: strings.phase.confirm,
        onPress: async () => {
          setClosing(true);

          try {
            await closePhase(phase, comments);
            await client.invalidateQueries();
          } catch (error) {
            recordError('close-phase', error);
            const reason = error instanceof ClosingError ? error.reason : 'server';
            Alert.alert(
              strings.phase.close,
              reason === 'pending'
                ? strings.phase.closePending
                : reason === 'refused'
                  ? strings.phase.closeRefused
                  : reason === 'changed'
                    ? strings.phase.closeChanged
                    : strings.phase.closeFailed,
            );
          } finally {
            setClosing(false);
          }
        },
      },
    ]);
  };

  return (
    <View className="gap-3 rounded-lg bg-surface p-4">
      <View className="gap-0.5">
        <Label>{strings.phase.close}</Label>
        <Caption>{strings.phase.closeHint}</Caption>
      </View>

      <Caption className="text-text">
        {strings.phase.closeFinal
          .replace('%s', String(phase.finalDone))
          .replace('%s', String(phase.finalTotal))}
      </Caption>

      {phase.finalDone < phase.finalTotal ? (
        <Button
          label={strings.phase.closeDoFinal}
          variant="secondary"
          size="md"
          onPress={() =>
            router.push({
              pathname: '/assessment/[kind]',
              params: { kind: 'final', program: phase.id },
            })
          }
        />
      ) : null}

      <TextInput
        value={comments}
        onChangeText={setComments}
        placeholder={strings.phase.closeComment}
        placeholderTextColor={colors.textMuted}
        accessibilityLabel={strings.phase.closeComment}
        multiline
        style={{
          minHeight: 72,
          padding: 14,
          borderRadius: radius.sm,
          backgroundColor: colors.surfaceMuted,
          color: colors.text,
          fontSize: typeScale.body.size,
        }}
      />

      <Button label={strings.phase.close} size="md" onPress={close} loading={closing} />
    </View>
  );
}

/** A phase the coach proposed: it only starts to count once it is taken. */
function Accept({ id }: { id: string }) {
  const client = useQueryClient();
  const [accepting, setAccepting] = useState(false);

  const accept = () => {
    Alert.alert(strings.phase.accept, strings.phase.acceptConfirm, [
      { text: strings.phase.cancel, style: 'cancel' },
      {
        text: strings.phase.confirm,
        onPress: async () => {
          setAccepting(true);

          const { error } = await supabase.rpc('set_program_status', {
            program_id: id,
            next_status: 'scheduled',
          });

          setAccepting(false);

          if (error) {
            Alert.alert(strings.phase.accept, strings.phase.acceptFailed);
            return;
          }

          await client.invalidateQueries();
        },
      },
    ]);
  };

  return (
    <View className="gap-3 rounded-lg bg-surface p-4">
      <View className="gap-0.5">
        <Label>{strings.phase.proposed}</Label>
        <Caption>{strings.phase.acceptConfirm}</Caption>
      </View>

      <Button label={strings.phase.accept} size="md" onPress={accept} loading={accepting} />
    </View>
  );
}

/**
 * The coach's reading of the report. The numbers were settled when the phase closed;
 * this is the part that needs a coach, and it is asked for, never automatic.
 */
function ReviewCard({ programId, summary }: { programId: string; summary: string | null }) {
  const client = useQueryClient();
  const [asking, setAsking] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const ask = async () => {
    setAsking(true);
    setFailure(null);

    try {
      await askReview(programId);
      await client.invalidateQueries({ queryKey: ['phase'] });
    } catch (error) {
      setFailure(error instanceof Error ? error.message : strings.review.failed);
    } finally {
      setAsking(false);
    }
  };

  return (
    <View className="gap-3 rounded-lg bg-surface p-4">
      <View className="gap-0.5">
        <Label>{strings.review.title}</Label>
        <Caption>{strings.review.hint}</Caption>
      </View>

      {summary ? <Body>{summary}</Body> : null}
      {failure ? <Caption className="text-danger">{failure}</Caption> : null}

      {summary ? null : (
        <Button
          label={asking ? strings.review.asking : strings.review.ask}
          variant="secondary"
          size="md"
          onPress={ask}
          loading={asking}
        />
      )}
    </View>
  );
}

export default function PhaseScreen() {
  const { session } = useSession();
  const params = useLocalSearchParams<{ id?: string }>();
  const client = useQueryClient();
  const phase = usePhase(session?.user.id, params.id ?? null);

  const [shifting, setShifting] = useState(false);

  const data = phase.data;

  const move = (direction: 'repeat' | 'advance') => {
    if (!data) {
      return;
    }

    const next = shiftFor({ weekOffset: data.weekOffset, weeks: data.weeks, direction });

    if (next === null) {
      Alert.alert(strings.phase.pace, strings.phase.atEdge);
      return;
    }

    // Said as it will be, worked out from the same rule the app reads the week by: the
    // shift counts from today and the end date stays where it is.
    const effect = shiftEffect({
      elapsedDays: daysBetween(data.startsOn, localDateToday()),
      totalDays: daysBetween(data.startsOn, data.endsOn),
      weeks: data.weeks,
      weekOffset: data.weekOffset,
      nextOffset: next,
    });
    const day = (offset: number) => format(fromLocalDate(addDays(data.startsOn, offset)), 'dd/MM');
    const end = format(fromLocalDate(data.endsOn), 'dd/MM');

    const body = [
      effect.today.after === effect.today.before
        ? strings.phase.shiftTodaySame.replace('%s', String(effect.today.after))
        : strings.phase.shiftToday
            .replace('%s', String(effect.today.after))
            .replace('%s', String(effect.today.before)),
      effect.next
        ? strings.phase.shiftNext
            .replace('%s', day(effect.next.from))
            .replace('%s', String(effect.next.week))
        : null,
      effect.last < data.weeks - 1
        ? strings.phase.shiftLastOutMany
            .replace('%s', end)
            .replace('%s', String(effect.last + 1))
            .replace('%s', String(data.weeks))
        : effect.last < data.weeks
          ? strings.phase.shiftLastOut.replace('%s', end).replace('%s', String(data.weeks))
          : next > 0
            ? strings.phase.shiftLastLonger.replace('%s', end).replace('%s', String(data.weeks))
            : null,
    ]
      .filter(Boolean)
      .join('\n\n');

    Alert.alert(direction === 'repeat' ? strings.phase.repeat : strings.phase.advance, body, [
      { text: strings.phase.cancel, style: 'cancel' },
      {
        text: strings.phase.confirm,
        onPress: async () => {
          setShifting(true);

          const { error } = await supabase.rpc('set_program_week_offset', {
            program_id: data.id,
            next_offset: next,
          });

          setShifting(false);

          if (error) {
            Alert.alert(strings.phase.pace, strings.phase.failed);
            return;
          }

          await client.invalidateQueries();
        },
      },
    ]);
  };

  if (!phase.isLoading && !data) {
    return (
      <Screen title={strings.phase.title} above={<Back />}>
        <EmptyState title={strings.progress.empty} body={strings.progress.emptyBody} items={[]} />
      </Screen>
    );
  }

  const range = data
    ? strings.phase.range
        .replace('%s', format(fromLocalDate(data.startsOn), 'dd/MM'))
        .replace('%s', format(fromLocalDate(data.endsOn), 'dd/MM'))
    : undefined;

  return (
    <Screen title={data?.name ?? strings.phase.title} subtitle={range} above={<Back />}>
      {phase.isLoading && !data ? <PhaseSkeleton /> : null}

      {data ? (
        <>
          {data.goal ? (
            <View className="gap-1 rounded-lg bg-surface p-4">
              <Label>{strings.phase.goal}</Label>
              <Body>{data.goal}</Body>
            </View>
          ) : null}

          <View className="gap-2 rounded-lg bg-surface p-4">
            <View className="gap-0.5">
              <Label>{strings.phase.weeks}</Label>
              <Caption>{strings.phase.weeksHint}</Caption>
            </View>

            {data.plan.map((week) => (
              <WeekRow
                key={week.number}
                number={week.number}
                sets={week.sets}
                label={week.label}
                current={week.number === data.current}
              />
            ))}
          </View>

          {data.status === 'proposed' ? <Accept id={data.id} /> : null}

          {data.status === 'proposed' || data.status === 'completed' ? null : (
            <View className="gap-3 rounded-lg bg-surface p-4">
              <View className="gap-0.5">
                <Label>{strings.phase.pace}</Label>
                <Caption>
                  {data.started
                    ? strings.phase.paceHint
                    : strings.progress.phaseStarts.replace(
                        '%s',
                        format(fromLocalDate(data.startsOn), 'dd/MM'),
                      )}
                </Caption>
                {data.weekOffset === 0 ? null : (
                  <Caption className="text-text">
                    {(data.weekOffset > 0 ? strings.phase.ahead : strings.phase.behind).replace(
                      '%s',
                      weeksWord(Math.abs(data.weekOffset)),
                    )}
                  </Caption>
                )}
              </View>

              <View className="flex-row gap-3">
                <View className="flex-1">
                  <Button
                    label={strings.phase.repeat}
                    variant="secondary"
                    size="md"
                    onPress={() => move('repeat')}
                    disabled={shifting}
                  />
                </View>
                <View className="flex-1">
                  <Button
                    label={strings.phase.advance}
                    variant="secondary"
                    size="md"
                    onPress={() => move('advance')}
                    disabled={shifting}
                  />
                </View>
              </View>
            </View>
          )}

          {data.report ? (
            <>
              <Report report={data.report} />
              <ReviewCard programId={data.id} summary={data.reviewSummary} />
            </>
          ) : data.over && data.status !== 'proposed' ? (
            <Closing
              phase={{
                id: data.id,
                number: data.number,
                name: data.name,
                startsOn: data.startsOn,
                endsOn: data.endsOn,
                weeks: data.weeks,
                finalDone: data.finalDone,
                finalTotal: data.finalTotal,
              }}
            />
          ) : null}

          <Diary programId={data.id} />

          {data.coachNotes ? (
            <View className="gap-1 rounded-lg bg-surface p-4">
              <Label>{strings.phase.coachNotes}</Label>
              <Body>{data.coachNotes}</Body>
            </View>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}
