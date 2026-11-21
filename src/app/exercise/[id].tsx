import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Tally } from '@/components/ui/tally';
import { Body, Caption, Headline, Label } from '@/components/ui/typography';
import { ValueStepper } from '@/components/ui/value-stepper';
import { DOUBLE_TAP_GUARD_MS, nextSet } from '@/features/session/actions';
import { defaultValue, describeTarget, prescriptionOf, setsDone } from '@/features/session/model';
import { RestBar } from '@/features/session/rest-bar';
import { formatClock } from '@/features/session/rest-timer';
import { useSessionStore } from '@/features/session/store';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { minTouchTarget, typeScale } from '@/theme/tokens';

/** A fact about the exercise, in a block of its own, the way a gym app prints it. */
function Fact({
  label,
  value,
  onPress,
}: {
  label: string;
  value: string;
  onPress?: () => void;
}) {
  const colors = useThemeColors();
  const body = (
    <View className="flex-1 gap-1 rounded-md bg-surface-muted p-3.5">
      <View className="flex-row items-center justify-between gap-2">
        <Caption numberOfLines={1} className="flex-1">
          {label}
        </Caption>
        {onPress ? (
          <MaterialCommunityIcons name="pencil-outline" size={16} color={colors.textMuted} />
        ) : null}
      </View>
      <Body numberOfLines={1} className="font-medium" style={{ fontVariant: ['tabular-nums'] }}>
        {value}
      </Body>
    </View>
  );

  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="flex-1 active:opacity-70"
    >
      {body}
    </Pressable>
  ) : (
    body
  );
}

/**
 * One exercise, open. The list screen is the plan; this is where the work is recorded,
 * so everything the hand needs is here and nothing else: what the phase asked for, the
 * rest, the sets that are in, and the one button that adds the next.
 */
export default function ExerciseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();

  const draft = useSessionStore((state) => state.draft);
  const store = useSessionStore();

  const exercise = draft?.exercises.find((entry) => entry.id === id) ?? null;

  const [load, setLoad] = useState(0);
  const [editingLoad, setEditingLoad] = useState(false);
  const [lastPress, setLastPress] = useState(0);
  const [note, setNote] = useState(() => exercise?.note ?? '');

  const signature = exercise ? `${exercise.id}:${exercise.sets.length}` : 'none';
  const [key, setKey] = useState(signature);
  const [value, setValue] = useState(() => (exercise ? defaultValue(exercise) : 0));

  // The stepper reopens on what the phase asked for after every set.
  if (key !== signature) {
    setKey(signature);
    setValue(exercise ? defaultValue(exercise) : 0);
  }

  if (!draft || !exercise) {
    return null;
  }

  const byTime = exercise.tracking === 'time' || exercise.tracking === 'max_time';
  const unit = byTime ? strings.session.seconds : strings.session.reps;
  const upcoming = nextSet(exercise);
  const rest = exercise.target.restSeconds ?? 0;

  const log = () => {
    const now = Date.now();
    if (now - lastPress < DOUBLE_TAP_GUARD_MS) {
      return;
    }
    setLastPress(now);

    void store.completeSet({
      exerciseId: exercise.id,
      value,
      addedLoadKg: load > 0 ? load : null,
    });
  };

  const askSkip = () => {
    Alert.alert(exercise.name, strings.session.skipReason, [
      { text: strings.common.cancel, style: 'cancel' },
      { text: 'Dor', onPress: () => void store.skip(exercise.id, 'Dor') },
      { text: 'Sem tempo', onPress: () => void store.skip(exercise.id, 'Sem tempo') },
      { text: strings.session.skip, onPress: () => void store.skip(exercise.id, null) },
    ]);
  };

  return (
    <View className="flex-1 bg-background" style={{ paddingTop: insets.top + 8 }}>
      <View className="flex-row items-center gap-2 px-5 pb-3">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={strings.common.back}
          onPress={() => router.back()}
          className="-ml-2 h-11 w-11 items-center justify-center rounded-md active:opacity-60"
        >
          <MaterialCommunityIcons name="chevron-left" size={28} color={colors.text} />
        </Pressable>

        <Body numberOfLines={1} className="flex-1 font-medium">
          {exercise.name}
        </Body>
      </View>

      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 20 }}
      >
        <View className="gap-6 px-5">
          <View className="overflow-hidden rounded-lg bg-surface-muted" style={{ aspectRatio: 4 / 3 }}>
            {exercise.imageUrl ? (
              <Image
                source={{ uri: exercise.imageUrl }}
                accessibilityLabel={exercise.name}
                style={{ width: '100%', height: '100%' }}
                contentFit="cover"
                transition={160}
              />
            ) : (
              <View className="flex-1 items-center justify-center">
                <MaterialCommunityIcons name="arm-flex-outline" size={56} color={colors.textMuted} />
              </View>
            )}
          </View>

          <Headline>{exercise.name}</Headline>

          <View className="flex-row gap-3">
            <Fact label={strings.session.setsAndReps} value={prescriptionOf(exercise)} />
            <Fact
              label={`${strings.session.load} (kg)`}
              value={String(load)}
              onPress={() => setEditingLoad((open) => !open)}
            />
          </View>

          {editingLoad ? (
            <ValueStepper
              value={load}
              onChange={setLoad}
              max={80}
              unit="kg"
              label={strings.session.load}
            />
          ) : null}

          {rest > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={strings.session.restStart}
              onPress={() => void store.restFor(exercise.id)}
              style={{ minHeight: minTouchTarget }}
              className="flex-row items-center gap-3 rounded-md bg-surface px-4 active:opacity-70"
            >
              <Text
                style={{ fontSize: typeScale.body.size, fontVariant: ['tabular-nums'] }}
                className="font-medium text-text"
              >
                {formatClock(rest)}
              </Text>
              <Caption className="flex-1">{strings.session.restBetween}</Caption>
              <MaterialCommunityIcons name="play" size={24} color={colors.text} />
            </Pressable>
          ) : null}

          <View className="gap-3">
            <View className="flex-row items-center justify-between gap-4">
              <Label>{strings.session.todaySets}</Label>
              <Tally total={exercise.target.sets ?? 0} done={setsDone(exercise)} />
            </View>

            {exercise.sets.length === 0 ? (
              <Caption>{strings.session.noSets}</Caption>
            ) : (
              <View className="gap-2.5 rounded-lg bg-surface p-4">
                {exercise.sets.map((set) => (
                  <View key={set.id} className="flex-row items-center gap-3">
                    <Caption style={{ fontVariant: ['tabular-nums'] }} className="w-6">
                      {set.setNumber}
                    </Caption>

                    <Body className="flex-1" style={{ fontVariant: ['tabular-nums'] }}>
                      {`${set.reps ?? set.seconds ?? 0} ${set.reps !== null ? strings.session.reps : strings.session.seconds}`}
                      {set.side
                        ? ` · ${set.side === 'left' ? strings.session.left : strings.session.right}`
                        : ''}
                      {set.addedLoadKg ? ` · ${set.addedLoadKg} kg` : ''}
                    </Body>

                    <Caption style={{ fontVariant: ['tabular-nums'] }}>
                      {new Date(set.completedAt).toLocaleTimeString('pt-BR', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </Caption>
                  </View>
                ))}
              </View>
            )}
          </View>

          {exercise.cues.length > 0 ? (
            <View className="gap-2.5">
              <Label>{strings.session.cues}</Label>
              <View className="gap-2.5 rounded-lg bg-surface p-4">
                {exercise.cues.map((cue) => (
                  <Body key={cue}>{cue}</Body>
                ))}
              </View>
            </View>
          ) : null}

          {exercise.target.notes ? <Caption>{exercise.target.notes}</Caption> : null}

          <View className="gap-2.5">
            <Label>{strings.session.note}</Label>
            <TextInput
              value={note}
              onChangeText={setNote}
              onBlur={() => store.saveNote(exercise.id, note.trim())}
              placeholder={strings.session.notePlaceholder}
              placeholderTextColor={colors.textMuted}
              multiline
              style={{ minHeight: 88, fontSize: typeScale.body.size, color: colors.text }}
              className="rounded-md bg-surface p-4 font-sans"
            />
          </View>

          {exercise.status === 'skipped' ? null : (
            <View className="flex-row items-center justify-between">
              <Button
                label={strings.session.undo}
                variant="ghost"
                size="md"
                fullWidth={false}
                icon="undo"
                onPress={() => void store.undo()}
              />
              <Button
                label={strings.session.skip}
                variant="ghost"
                size="md"
                fullWidth={false}
                icon="debug-step-over"
                onPress={askSkip}
              />
            </View>
          )}
        </View>
      </ScrollView>

      <View
        className="gap-3 rounded-t-lg bg-surface px-5 pt-4"
        style={{
          paddingBottom: insets.bottom + 14,
          // The one lifted thing on the screen, so it is allowed a shadow.
          elevation: 12,
          shadowColor: '#000',
          shadowOpacity: 0.1,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: -4 },
        }}
      >
        <RestBar
          rest={draft.rest}
          upNext={`${exercise.name}, ${strings.session.setOpen.replace('%s', String(upcoming.setNumber))}`}
          onAdjust={(delta) => void store.nudge(delta)}
          onSkip={() => void store.stopRest()}
        />

        {exercise.status === 'skipped' ? (
          <Button
            label={strings.session.resume}
            variant="secondary"
            icon="undo"
            onPress={() => store.resume(exercise.id)}
          />
        ) : (
          <>
            <Caption className="text-center">
              {exercise.target.sets
                ? strings.session.setOf
                    .replace('%s', String(upcoming.setNumber))
                    .replace('%s', String(exercise.target.sets))
                : strings.session.setOpen.replace('%s', String(upcoming.setNumber))}
              {exercise.perSide
                ? ` · ${upcoming.side === 'left' ? strings.session.left : strings.session.right}`
                : ''}
              {` · ${strings.session.target.toLowerCase()} ${describeTarget(exercise)}`}
            </Caption>

            <ValueStepper
              value={value}
              onChange={setValue}
              unit={unit}
              label={unit}
              size="inline"
            />

            <Button
              label={strings.session.logSet}
              icon="check-bold"
              onPress={log}
              testID="log-set"
            />
          </>
        )}
      </View>
    </View>
  );
}
