import { format } from 'date-fns';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { Back } from '@/components/ui/back';
import { Screen } from '@/components/ui/screen';
import { Body, Caption } from '@/components/ui/typography';
import { useSession } from '@/features/auth/session-provider';
import { usePhases, type Phase } from '@/features/progress/use-phases';
import { fromLocalDate, localDateToday, type LocalDate } from '@/lib/local-date';
import { strings } from '@/strings';
import { typeScale } from '@/theme/tokens';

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

export default function PhasesScreen() {
  const { session } = useSession();
  const phases = usePhases(session?.user.id);
  const today = localDateToday();

  return (
    <Screen title={strings.progress.phases} subtitle={strings.progress.phasesHint} above={<Back />}>
      <View className="gap-1 rounded-lg bg-surface px-4 py-2">
        {(phases.data ?? []).map((phase) => (
          <Pressable
            key={phase.id}
            accessibilityRole="button"
            accessibilityLabel={phase.name}
            onPress={() => router.push({ pathname: '/phase', params: { id: phase.id } })}
            className="flex-row items-center gap-3 py-2.5 active:opacity-70"
          >
            <View
              style={{ width: 34, height: 34, borderRadius: 8 }}
              className={`items-center justify-center ${
                stateOf(phase, today) === strings.progress.phaseActive
                  ? 'bg-accent-fill'
                  : 'bg-background'
              }`}
            >
              <Text
                style={{ fontSize: typeScale.caption.size, fontVariant: ['tabular-nums'] }}
                className={`font-bold ${
                  stateOf(phase, today) === strings.progress.phaseActive
                    ? 'text-on-accent'
                    : 'text-text'
                }`}
              >
                {phase.number}
              </Text>
            </View>

            <View className="min-w-0 flex-1 gap-0.5">
              <Body numberOfLines={1} className="font-medium">
                {phase.name}
              </Body>
              <Caption numberOfLines={1} style={{ fontVariant: ['tabular-nums'] }}>
                {`${strings.progress.phaseRange
                  .replace('%s', format(fromLocalDate(phase.startsOn), 'dd/MM'))
                  .replace('%s', format(fromLocalDate(phase.endsOn), 'dd/MM'))} · ${
                  phase.done === 1
                    ? strings.progress.phaseDoneOne
                    : strings.progress.phaseDone.replace('%s', String(phase.done))
                }`}
              </Caption>
            </View>

            <Caption>{stateOf(phase, today)}</Caption>
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}
