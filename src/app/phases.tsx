import { format } from 'date-fns';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Back } from '@/components/ui/back';
import { Screen } from '@/components/ui/screen';
import { Skeleton, SkeletonScreen } from '@/components/ui/skeleton';
import { Body, Caption, Muted } from '@/components/ui/typography';
import { WorkoutBadge } from '@/components/ui/workout-badge';
import { useSession } from '@/features/auth/session-provider';
import { LoadFailed } from '@/features/progress/load-failed';
import { TextBone } from '@/features/progress/text-bone';
import { usePhases, type Phase } from '@/features/progress/use-phases';
import { isWaiting } from '@/lib/is-waiting';
import { fromLocalDate, localDateToday, type LocalDate } from '@/lib/local-date';
import { strings } from '@/strings';
import { radius } from '@/theme/tokens';

const BADGE = 34;
const ROW = 'flex-row items-center gap-3 px-4';

/**
 * What the phase is today, read from its dates and not only from its status: a phase
 * that was scheduled and whose first day has come is being lived, and calling it
 * scheduled while I train it says the wrong thing.
 */
function stateOf(phase: Phase, today: LocalDate): string {
  if (phase.status === 'completed' || phase.status === 'archived') {
    return strings.progress.phaseDoneLabel;
  }

  const running = phase.status === 'active' || (today >= phase.startsOn && today <= phase.endsOn);

  return running ? strings.progress.phaseActive : strings.progress.phaseScheduled;
}

/** The phase being lived is the one card; the others are lines on the page. */
function PhaseRow({ phase, today }: { phase: Phase; today: LocalDate }) {
  const state = stateOf(phase, today);
  const running = state === strings.progress.phaseActive;
  const span = `${strings.progress.phaseRange
    .replace('%s', format(fromLocalDate(phase.startsOn), 'dd/MM'))
    .replace('%s', format(fromLocalDate(phase.endsOn), 'dd/MM'))}, ${
    phase.done === 1
      ? strings.progress.phaseDoneOne
      : strings.progress.phaseDone.replace('%s', String(phase.done))
  }`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${phase.name}, ${state}, ${span}`}
      onPress={() => router.push({ pathname: '/phase', params: { id: phase.id } })}
      className={`${ROW} active:opacity-70 ${running ? 'rounded-lg bg-surface py-4' : 'py-2'}`}
    >
      <WorkoutBadge code={String(phase.number)} size={BADGE} today={running} onPage={!running} />

      <View className="min-w-0 flex-1">
        <Body className="font-medium">{phase.name}</Body>
        <Caption style={{ fontVariant: ['tabular-nums'] }}>{span}</Caption>
      </View>

      <Caption>{state}</Caption>
    </Pressable>
  );
}

function PhasesSkeleton() {
  return (
    <SkeletonScreen>
      <View className="gap-2">
        {[true, false, false].map((running, index) => (
          <View key={index} className={`${ROW} ${running ? 'rounded-lg bg-surface py-4' : 'py-2'}`}>
            <Skeleton
              width={BADGE}
              height={BADGE}
              radius={radius.sm}
              tone={running ? 'muted' : 'surface'}
            />
            <View className="flex-1">
              <TextBone width="65%" tone={running ? 'muted' : 'surface'} />
              <TextBone width="45%" step="caption" tone={running ? 'muted' : 'surface'} />
            </View>
          </View>
        ))}
      </View>
    </SkeletonScreen>
  );
}

export default function PhasesScreen() {
  const { session } = useSession();
  const phases = usePhases(session?.user.id);
  const today = localDateToday();

  return (
    <Screen title={strings.progress.phases} subtitle={strings.progress.phasesHint} above={<Back />}>
      {!phases.data ? (
        isWaiting(phases) ? (
          <PhasesSkeleton />
        ) : (
          <LoadFailed
            message={strings.progress.phasesFailed}
            onRetry={() => void phases.refetch()}
          />
        )
      ) : phases.data.length === 0 ? (
        <Muted>{strings.progress.phasesEmpty}</Muted>
      ) : (
        <View className="gap-2">
          {phases.data.map((phase) => (
            <PhaseRow key={phase.id} phase={phase} today={today} />
          ))}
        </View>
      )}
    </Screen>
  );
}
