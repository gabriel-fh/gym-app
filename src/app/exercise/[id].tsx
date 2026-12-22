import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { router, useLocalSearchParams } from 'expo-router';
import { format } from 'date-fns';
import { useEffect, useRef, useState } from 'react';
import { Image } from 'expo-image';
import * as WebBrowser from 'expo-web-browser';
import { Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { AnimatedScrollView } from '@/components/ui/reacticx/templates/parallax-header';
import { Tally } from '@/components/ui/tally';
import { Body, Caption, Label, ScreenTitle } from '@/components/ui/typography';
import { Scale } from '@/components/ui/scale';
import { ValueStepper } from '@/components/ui/value-stepper';
import { useExerciseImage } from '@/features/exercises/exercise-image';
import { GIF_MAX_MS } from '@/features/exercises/gif-encode';
import { MediaSheet, type MediaWork } from '@/features/exercises/media-sheet';
import { MovementMedia } from '@/features/exercises/movement-media';
import {
  discardPickedVideo,
  hasOwnImage,
  pickExerciseVideo,
  replaceExerciseImage,
  replaceExerciseVideo,
  restoreExerciseImage,
} from '@/features/exercises/replace-image';
import { IssueSheet } from '@/features/issues/issue-sheet';
import { queueIssue } from '@/features/issues/persist';
import { DOUBLE_TAP_GUARD_MS, nextSet } from '@/features/session/actions';
import type { SetLog } from '@/features/session/model';
import { defaultValue, describeTarget, prescriptionOf, setsDone } from '@/features/session/model';
import { HoldClock } from '@/features/session/hold-clock';
import { readHold } from '@/features/session/hold-timer';
import { RestPanel } from '@/features/session/rest-panel';
import { RestRow } from '@/features/session/rest-row';
import { SetSheet } from '@/features/session/set-sheet';
import { outingText } from '@/features/progress/outing-text';
import { useMovementHistory } from '@/features/progress/use-history';
import { useSessionStore } from '@/features/session/store';
import { REST_EXTEND_SECONDS } from '@/lib/notifications';
import { writeDecimal } from '@/lib/decimal';
import { haptics } from '@/lib/haptics';
import { fromLocalDate } from '@/lib/local-date';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { typeScale } from '@/theme/tokens';

/**
 * The stills are portrait, so a short header cuts the head and the feet off the
 * movement, which is the one thing the picture is there to show.
 */
const HEADER_IMAGE_HEIGHT = 340;

/** A fact about the exercise, in a block of its own, the way a gym app prints it. */
function Fact({ label, value, onPress }: { label: string; value: string; onPress?: () => void }) {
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

  // Opens on the load the last set of this exercise went in with, so coming back to the
  // screen shows the weight that is on the body rather than zero.
  const [load, setLoad] = useState(() => exercise?.sets.at(-1)?.addedLoadKg ?? 0);
  // A set was logged on this visit, so the set that just went in can be rated where it
  // was finished. Reps in reserve belong to one set, not to the exercise.
  const [rated, setRated] = useState(false);
  // A set held for time, counting since this instant. Null while no hold is running.
  const [holdStartedAt, setHoldStartedAt] = useState<number | null>(null);
  const [editingLoad, setEditingLoad] = useState(false);
  const [lastPress, setLastPress] = useState(0);
  const [note, setNote] = useState(() => exercise?.note ?? '');
  const [editing, setEditing] = useState<SetLog | null>(null);
  const [swapping, setSwapping] = useState(false);
  const [own, setOwn] = useState(false);
  const [work, setWork] = useState<MediaWork | null>(null);
  /** Raised to stop a clip being turned into a GIF; read between its frames. */
  const stopWork = useRef(false);

  const userId = draft?.userId ?? null;
  const catalogId = exercise?.exerciseId ?? null;

  useEffect(() => {
    if (!userId || !catalogId) {
      return;
    }

    let alive = true;

    void hasOwnImage(userId, catalogId).then((result) => {
      if (alive) {
        setOwn(result);
      }
    });

    return () => {
      alive = false;
    };
  }, [userId, catalogId]);

  const setSheet = useRef<BottomSheetModal | null>(null);
  const issueSheet = useRef<BottomSheetModal | null>(null);
  const mediaSheet = useRef<BottomSheetModal | null>(null);

  // Leaving the exercise gives up a GIF still being made.
  useEffect(
    () => () => {
      stopWork.current = true;
    },
    [],
  );

  const signature = exercise ? `${exercise.id}:${exercise.sets.length}` : 'none';
  const [key, setKey] = useState(signature);
  const [value, setValue] = useState(() => (exercise ? defaultValue(exercise) : 0));

  // The stepper reopens on what the phase asked for after every set.
  if (key !== signature) {
    setKey(signature);
    setValue(exercise ? defaultValue(exercise) : 0);
  }

  const last = useMovementHistory(draft?.userId, exercise?.exerciseId)?.outings[0];

  const blur = useExerciseImage(exercise?.imagePath, exercise?.imageUrl);

  if (!draft || !exercise) {
    return null;
  }

  const byTime = exercise.tracking === 'time' || exercise.tracking === 'max_time';
  const unit = byTime ? strings.session.seconds : strings.session.reps;
  const upcoming = nextSet(exercise);
  const rest = exercise.target.restSeconds ?? 0;
  // While this exercise rests, the panel at the foot holds the count; the row above goes
  // back to what the phase asks for, so the screen never shows the number twice.
  const resting = draft.rest.status === 'running' && draft.rest.exerciseId === exercise.id;
  // Every set asked for is in: one more is still allowed, but as an extra, said plainly.
  const planDone = exercise.target.sets !== null && setsDone(exercise) >= exercise.target.sets;
  // The set logged on this visit, the one the footer offers to rate.
  // It stays through the answer, so the number and the word can be read and corrected;
  // the next set logged takes its place, and leaving the screen closes it.
  const scored = rated ? (exercise.sets.at(-1) ?? null) : null;

  // Sets already in that do not carry the load now on the chip.
  const staleLoad = exercise.sets.filter(
    (set) => (set.addedLoadKg ?? 0) !== (load > 0 ? load : 0),
  ).length;
  const setLabel = exercise.target.sets
    ? strings.session.setOf
        .replace('%s', String(upcoming.setNumber))
        .replace('%s', String(exercise.target.sets))
    : strings.session.setOpen.replace('%s', String(upcoming.setNumber));

  const log = (seconds?: number) => {
    const now = Date.now();
    if (now - lastPress < DOUBLE_TAP_GUARD_MS) {
      return;
    }
    setLastPress(now);

    haptics.confirm();
    void store.completeSet({
      exerciseId: exercise.id,
      // A hold is worth what it really lasted, not what was asked for.
      value: seconds ?? value,
      addedLoadKg: load > 0 ? load : null,
    });

    setRated(true);
    setHoldStartedAt(null);
  };

  const swapImage = async () => {
    if (!draft || swapping) {
      return;
    }

    setSwapping(true);

    try {
      const result = await replaceExerciseImage(draft.userId, exercise.exerciseId);

      if (result.status === 'denied') {
        Alert.alert(strings.session.replaceImage, strings.session.imageDenied);
        return;
      }

      if (result.status === 'failed') {
        Alert.alert(strings.session.replaceImage, strings.session.imageFailed);
        return;
      }

      if (result.status === 'done') {
        store.changeImage(exercise.id, {
          imagePath: result.path,
          ownAnimationPath: null,
          ownImage: true,
        });
        setOwn(true);
      }
    } finally {
      setSwapping(false);
    }
  };

  const convert = async (uri: string) => {
    stopWork.current = false;
    let shown = -1;
    setWork({ step: 'reading', fraction: 0 });

    try {
      const result = await replaceExerciseVideo(draft.userId, exercise.exerciseId, uri, {
        // A frame is a fraction of a percent: the bar is told when a whole one passes.
        progress: (step, fraction) => {
          const mark =
            (step === 'reading' ? 0 : step === 'encoding' ? 1000 : 2000) +
            Math.round(fraction * 100);

          if (mark !== shown) {
            shown = mark;
            setWork({ step, fraction });
          }
        },
        cancelled: () => stopWork.current,
      });

      setWork(null);
      mediaSheet.current?.dismiss();

      if (result.status === 'done') {
        store.changeImage(exercise.id, {
          imagePath: result.path,
          ownAnimationPath: result.animationPath,
          ownImage: true,
        });
        setOwn(true);
      } else if (result.status !== 'cancelled') {
        Alert.alert(
          strings.session.mediaVideo,
          result.status === 'unreadable'
            ? strings.session.videoUnreadable
            : result.status === 'tooBig'
              ? strings.session.gifTooBig
              : strings.session.gifFailed,
        );
      }
    } finally {
      discardPickedVideo(uri);
    }
  };

  const swapVideo = async () => {
    if (!draft || swapping || work) {
      return;
    }

    setSwapping(true);

    try {
      const picked = await pickExerciseVideo();

      if (picked.status === 'denied') {
        Alert.alert(strings.session.mediaVideo, strings.session.imageDenied);
        return;
      }

      if (picked.status !== 'picked') {
        return;
      }

      // Half a second of grace: a clip cut at twenty seconds rarely measures exactly that.
      if (picked.durationMs <= GIF_MAX_MS + 500) {
        void convert(picked.uri);
        return;
      }

      Alert.alert(
        strings.session.videoLongTitle,
        strings.session.videoLong.replace('%s', String(Math.round(picked.durationMs / 1000))),
        [
          {
            text: strings.common.cancel,
            style: 'cancel',
            onPress: () => discardPickedVideo(picked.uri),
          },
          { text: strings.session.videoLongUse, onPress: () => void convert(picked.uri) },
        ],
        { onDismiss: () => undefined },
      );
    } finally {
      setSwapping(false);
    }
  };

  const restoreImage = async () => {
    if (!draft || swapping) {
      return;
    }

    setSwapping(true);

    try {
      const result = await restoreExerciseImage(draft.userId, exercise.exerciseId);

      if (result.status === 'failed') {
        Alert.alert(strings.session.restoreImage, strings.session.imageFailed);
        return;
      }

      store.changeImage(exercise.id, {
        imagePath: result.path,
        ownAnimationPath: null,
        ownImage: false,
      });
      setOwn(false);
    } finally {
      setSwapping(false);
    }
  };

  const askSkip = () => {
    Alert.alert(exercise.name, strings.session.skipReason, [
      { text: strings.common.cancel, style: 'cancel' },
      {
        text: strings.session.skipPain,
        onPress: () => void store.skip(exercise.id, strings.session.skipPain),
      },
      {
        text: strings.session.skipNoTime,
        onPress: () => void store.skip(exercise.id, strings.session.skipNoTime),
      },
      { text: strings.session.skip, onPress: () => void store.skip(exercise.id, null) },
    ]);
  };

  const navHeight = insets.top + 52;

  const back = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={strings.common.back}
      onPress={() => router.back()}
      className="h-11 w-11 items-center justify-center rounded-full bg-surface active:opacity-70"
    >
      <MaterialCommunityIcons name="chevron-left" size={26} color={colors.text} />
    </Pressable>
  );

  /**
   * The bar the header hands over to. Its ground is the exercise's own still, blurred
   * and darkened, with the name in light on top: `expo-blur` on Android barely blurs
   * what is behind it, so the blur is applied to the image itself and the contrast
   * comes from a scrim rather than from a pale wash.
   */
  const navBar = (
    <View style={{ height: navHeight }} className="overflow-hidden">
      {blur ? (
        <Image
          source={blur.source}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          blurRadius={30}
        />
      ) : null}

      <View style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: 0.6 }]} />

      <View style={{ paddingTop: insets.top }} className="flex-1 flex-row items-center gap-3 px-5">
        {back}
        <Body numberOfLines={1} className="flex-1 font-medium text-on-accent">
          {exercise.name}
        </Body>
      </View>
    </View>
  );

  return (
    <View className="flex-1 bg-background">
      <AnimatedScrollView
        headerMaxHeight={HEADER_IMAGE_HEIGHT}
        topBarHeight={navHeight}
        HeaderComponent={
          <MovementMedia
            animationPath={exercise.animationPath}
            ownAnimationPath={exercise.ownAnimationPath}
            imagePath={exercise.imagePath}
            imageUrl={exercise.imageUrl}
            ownImage={exercise.ownImage || own}
            height={HEADER_IMAGE_HEIGHT}
            label={exercise.name}
          />
        }
        HeaderNavbarComponent={
          <View style={{ paddingTop: insets.top + 6 }} className="px-5">
            {back}
          </View>
        }
        TopNavBarComponent={navBar}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 20 }}
      >
        <View className="gap-6 px-5 pt-5">
          <View className="gap-1">
            <ScreenTitle numberOfLines={3}>{exercise.name}</ScreenTitle>
            <Caption>{prescriptionOf(exercise)}</Caption>
          </View>

          <View className="flex-row gap-3">
            <Fact
              label={`${strings.session.load} (kg)`}
              value={String(load)}
              onPress={() => setEditingLoad((open) => !open)}
            />
            {rest > 0 ? (
              <RestRow
                plannedSeconds={rest}
                rest={resting ? { status: 'idle' } : draft.rest}
                exerciseId={exercise.id}
                onStart={() => void store.restFor(exercise.id)}
                onStop={() => void store.stopRest()}
                compact
              />
            ) : null}
          </View>

          {editingLoad ? (
            <View className="gap-3">
              <ValueStepper
                value={load}
                onChange={setLoad}
                max={80}
                unit="kg"
                label={strings.session.load}
                typeable
                decimals
              />

              {/* The load is remembered after the fact as often as before, so the sets
                  already in can take it without going through each one. */}
              {load > 0 && staleLoad > 0 ? (
                <Button
                  label={(staleLoad === 1
                    ? strings.session.loadApplyOne
                    : strings.session.loadApply
                  ).replace('%s', String(load))}
                  variant="secondary"
                  size="md"
                  icon="content-save-outline"
                  onPress={() => store.changeLoad(exercise.id, load > 0 ? load : null)}
                />
              ) : null}
            </View>
          ) : null}

          {last ? (
            <View className="flex-row">
              <Fact
                label={strings.movement.lastTime.replace(
                  '%s',
                  format(fromLocalDate(last.date), 'dd/MM'),
                )}
                value={outingText(last)}
              />
            </View>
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
                  <Pressable
                    key={set.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${strings.session.editSet} ${set.setNumber}`}
                    onPress={() => {
                      if (editing) {
                        return;
                      }
                      setEditing(set);
                      setSheet.current?.present();
                    }}
                    className="flex-row items-center gap-3 py-1 active:opacity-60"
                  >
                    <Caption style={{ fontVariant: ['tabular-nums'] }} className="w-6">
                      {set.setNumber}
                    </Caption>

                    <Body className="flex-1" style={{ fontVariant: ['tabular-nums'] }}>
                      {`${set.reps ?? set.seconds ?? 0} ${set.reps !== null ? strings.session.reps : strings.session.seconds}`}
                      {set.side
                        ? `, ${(set.side === 'left' ? strings.session.left : strings.session.right).toLowerCase()}`
                        : ''}
                      {set.addedLoadKg ? `, ${writeDecimal(set.addedLoadKg)} kg` : ''}
                      {set.rir !== null ? `, ${strings.session.rirShort} ${set.rir}` : ''}
                    </Body>

                    {/* A set left unrated says so on its own line, which is also where
                        it gets rated later. */}
                    {set.rir === null ? <Caption>{strings.session.rirMissing}</Caption> : null}

                    <Caption style={{ fontVariant: ['tabular-nums'] }}>
                      {new Date(set.completedAt).toLocaleTimeString('pt-BR', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </Caption>

                    <MaterialCommunityIcons
                      name="pencil-outline"
                      size={15}
                      color={colors.textMuted}
                    />
                  </Pressable>
                ))}
              </View>
            )}

            {exercise.status === 'skipped' ? null : (
              <View className="flex-row items-center justify-between">
                <Button
                  label={strings.session.undo}
                  variant="ghost"
                  size="md"
                  fullWidth={false}
                  icon="undo"
                  onPress={() => void store.undo(exercise.id)}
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

          {/* Doubt about the movement comes while it is being done, so the clip is
              one tap from the set, not only from the day read beforehand. It sits
              under the cues, where the doubt about the movement is read. */}
          {exercise.videoUrl ? (
            <Button
              label={strings.movement.video}
              variant="secondary"
              size="md"
              icon="play-circle-outline"
              onPress={() => void WebBrowser.openBrowserAsync(exercise.videoUrl as string)}
            />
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

          <View className="flex-row items-center justify-between">
            <Button
              label={strings.issues.title}
              variant="ghost"
              size="md"
              fullWidth={false}
              icon="flag-outline"
              onPress={() => issueSheet.current?.present()}
            />

            <Button
              label={strings.session.replaceImage}
              variant="ghost"
              size="md"
              fullWidth={false}
              icon="image-outline"
              loading={swapping}
              onPress={() => mediaSheet.current?.present()}
            />
          </View>
        </View>
      </AnimatedScrollView>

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
        {/* The set that just went in holds the footer alone, rated while the hands
            remember it. The rest is already counting behind it and takes the footer
            back the moment the bar is let go, so the screen never asks a question over
            a running clock. The set's own line in the list carries the number from
            then on, and an unanswered set can be filled there. */}
        {scored ? (
          <View className="gap-2.5">
            <Scale
              label={strings.session.rirForSet
                .replace('%s', String(scored.setNumber))
                .concat(
                  scored.side
                    ? `, ${scored.side === 'left' ? strings.session.left : strings.session.right}`.toLowerCase()
                    : '',
                )}
              words={strings.session.rirWords}
              value={scored.rir}
              onChange={(next) => store.edit(exercise.id, scored.id, { rir: next })}
              onSettle={() => setRated(false)}
              startsAt={0}
            />
            {scored.rir === null ? <Caption>{strings.session.rirHelp}</Caption> : null}
            <Button
              label={strings.session.rirSkip}
              variant="ghost"
              size="md"
              onPress={() => setRated(false)}
            />
          </View>
        ) : exercise.status === 'skipped' ? (
          <Button
            label={strings.session.resume}
            variant="secondary"
            icon="undo"
            onPress={() => store.resume(exercise.id)}
          />
        ) : resting ? (
          <RestPanel
            rest={draft.rest}
            next={exercise.status === 'done' ? null : setLabel}
            onExtend={() => void store.extend(REST_EXTEND_SECONDS, exercise.id)}
            onSkip={() => void store.stopRest()}
          />
        ) : (
          <>
            {planDone ? (
              <Body className="text-center">
                {strings.session.planDone.replace('%s', String(exercise.target.sets))}
              </Body>
            ) : (
              <Caption className="text-center">
                {setLabel}
                {exercise.perSide
                  ? `, ${(upcoming.side === 'left' ? strings.session.left : strings.session.right).toLowerCase()}`
                  : ''}
                {`: ${describeTarget(exercise)}`}
              </Caption>
            )}

            {byTime && holdStartedAt !== null ? (
              <HoldClock
                startedAt={holdStartedAt}
                // A hold to failure has no mark to pass, so nothing buzzes at the default.
                targetSeconds={exercise.tracking === 'max_time' || value <= 0 ? null : value}
              />
            ) : (
              <ValueStepper
                value={value}
                onChange={setValue}
                unit={unit}
                label={unit}
                size="inline"
              />
            )}

            <Button
              label={
                byTime && holdStartedAt !== null
                  ? strings.session.holdFinish
                  : byTime
                    ? strings.session.holdStart
                    : !planDone
                      ? strings.session.logSet
                      : !exercise.perSide
                        ? strings.session.extraSet
                        : upcoming.side === 'right'
                          ? strings.session.extraSetRight
                          : strings.session.extraSetLeft
              }
              icon={
                byTime && holdStartedAt === null
                  ? 'play'
                  : planDone && !byTime
                    ? 'plus'
                    : 'check-bold'
              }
              variant={planDone && !byTime ? 'secondary' : undefined}
              onPress={() => {
                if (!byTime) {
                  log();
                  return;
                }

                if (holdStartedAt === null) {
                  setHoldStartedAt(Date.now());
                  return;
                }

                log(Math.max(1, readHold(holdStartedAt, Date.now(), null).seconds));
              }}
              testID="log-set"
            />

            {/* The clock is the way in; marking by hand stays for a hold already counted
                on a watch, and for giving up one that went wrong. */}
            {byTime ? (
              <Button
                label={
                  holdStartedAt === null ? strings.session.holdManual : strings.session.holdCancel
                }
                variant="ghost"
                size="md"
                onPress={() => (holdStartedAt === null ? log() : setHoldStartedAt(null))}
              />
            ) : null}
          </>
        )}

        {/* The last set used to throw the screen away with it, before its own rating could
            be answered. Leaving is a tap now, and it waits however long that takes. */}
        {planDone && exercise.status !== 'skipped' ? (
          <Button
            label={strings.session.backToSession}
            icon="check-bold"
            onPress={() => router.dismissTo('/session')}
          />
        ) : null}
      </View>

      <SetSheet
        ref={setSheet}
        exercise={exercise}
        set={editing}
        onSave={(change) => {
          if (editing) {
            store.edit(exercise.id, editing.id, change);
          }
        }}
        onClose={() => setSheet.current?.dismiss()}
        onDismiss={() => setEditing(null)}
      />

      <MediaSheet
        ref={mediaSheet}
        own={own}
        work={work}
        onPhoto={() => {
          mediaSheet.current?.dismiss();
          void swapImage();
        }}
        onVideo={() => void swapVideo()}
        onRestore={() => {
          mediaSheet.current?.dismiss();
          void restoreImage();
        }}
        onCancelWork={() => {
          stopWork.current = true;
        }}
        onDismiss={() => {
          // Closed by the back button while a GIF is made: the same as cancelling it.
          stopWork.current = true;
        }}
      />

      <IssueSheet
        ref={issueSheet}
        exerciseName={exercise.name}
        onClose={() => issueSheet.current?.dismiss()}
        onReport={(input) =>
          queueIssue(
            {
              userId: draft.userId,
              programId: draft.programId,
              sessionId: draft.id,
              exerciseId: exercise.exerciseId,
              localDate: draft.localDate,
            },
            input,
          )
        }
      />
    </View>
  );
}
