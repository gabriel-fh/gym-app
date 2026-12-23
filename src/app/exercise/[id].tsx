import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Image } from 'expo-image';
import * as WebBrowser from 'expo-web-browser';
import { Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { AnimatedScrollView } from '@/components/ui/reacticx/templates/parallax-header';
import { Tally } from '@/components/ui/tally';
import { TextAction } from '@/components/ui/text-action';
import { Body, Caption, Label, Muted, ScreenTitle } from '@/components/ui/typography';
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
import { Fact, ListAction, LooseAction } from '@/features/session/exercise-actions';
import { HoldClock } from '@/features/session/hold-clock';
import { readHold } from '@/features/session/hold-timer';
import { RestPanel } from '@/features/session/rest-panel';
import { sideText } from '@/features/session/set-rows';
import { SetSheet } from '@/features/session/set-sheet';
import { SetTable } from '@/features/session/set-table';
import { useHistoryWaiting, useMovementHistory } from '@/features/progress/use-history';
import { useSessionStore } from '@/features/session/store';
import { REST_EXTEND_SECONDS } from '@/lib/notifications';
import { writeDecimal } from '@/lib/decimal';
import { formatClock } from '@/lib/duration';
import { haptics } from '@/lib/haptics';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { fontFamily, typeScale } from '@/theme/tokens';

/**
 * Low enough for the sets to share the first screen with the movement. The picture sits
 * whole in it, because the head and the feet are what it is there to show.
 */
const HEADER_IMAGE_HEIGHT = 232;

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
  // The plan is done and one more set was asked for, so the count is back in the footer.
  const [extra, setExtra] = useState(false);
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

  const last = useMovementHistory(draft?.userId, exercise?.exerciseId)?.outings[0] ?? null;
  const waiting = useHistoryWaiting(draft?.userId);

  const blur = useExerciseImage(exercise?.imagePath, exercise?.imageUrl);

  if (!draft || !exercise) {
    return null;
  }

  const byTime = exercise.tracking === 'time' || exercise.tracking === 'max_time';
  const unit = byTime ? strings.session.seconds : strings.session.reps;
  const upcoming = nextSet(exercise);
  const rest = exercise.target.restSeconds ?? 0;
  // While this exercise rests, the panel at the foot holds the count; the block above keeps
  // saying what the phase asks for, so the screen never shows the number twice.
  const resting = draft.rest.status === 'running' && draft.rest.exerciseId === exercise.id;
  // Every set asked for is in: one more is still allowed, but as an extra, said plainly.
  const planDone = exercise.target.sets !== null && setsDone(exercise) >= exercise.target.sets;
  const addingExtra = planDone && extra;
  // The set logged on this visit, the one the footer offers to rate.
  // It stays through the answer, so the number and the word can be read and corrected;
  // the next set logged takes its place, and leaving the screen closes it.
  const scored = rated ? (exercise.sets.at(-1) ?? null) : null;

  // Sets already in that do not carry the load now on the chip.
  const staleLoad = exercise.sets.filter(
    (set) => (set.addedLoadKg ?? 0) !== (load > 0 ? load : 0),
  ).length;
  const setLabel =
    exercise.target.sets && !planDone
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
    setExtra(false);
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

  const navHeight = insets.top + 60;

  const back = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={strings.common.back}
      onPress={() => router.back()}
      hitSlop={4}
      className="h-12 w-12 items-center justify-center rounded-md bg-surface-muted active:opacity-70"
    >
      <MaterialCommunityIcons name="chevron-left" size={28} color={colors.text} />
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

  const extraLabel = !exercise.perSide
    ? strings.session.extraSet
    : upcoming.side === 'right'
      ? strings.session.extraSetRight
      : strings.session.extraSetLeft;
  const holding = byTime && holdStartedAt !== null;

  const backToSession = () => router.dismissTo('/session');

  const asked = (
    <Caption className="text-center" style={{ fontVariant: ['tabular-nums'] }}>
      {setLabel}
      {upcoming.side ? `, ${sideText(upcoming.side)}` : ''}
      {`: ${describeTarget(exercise)}`}
    </Caption>
  );

  const logButton = (
    <Button
      label={
        holding
          ? strings.session.holdFinish
          : byTime
            ? strings.session.holdStart
            : strings.session.logSet
      }
      fullWidth={!addingExtra}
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
            wholeStill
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
        <View className="px-5 pt-3.5">
          <View className="flex-row items-center justify-between gap-4">
            <View className="min-w-0 flex-1">
              <ScreenTitle>{exercise.name}</ScreenTitle>
              <Muted>{prescriptionOf(exercise)}</Muted>
              {exercise.target.notes ? <Caption>{exercise.target.notes}</Caption> : null}
            </View>
            <View>
              <Tally total={exercise.target.sets ?? 0} done={setsDone(exercise)} size={28} />
            </View>
          </View>

          <View className="flex-row gap-2 py-3">
            <Fact
              value={`${writeDecimal(load)} kg`}
              label={strings.session.load}
              icon="pencil-outline"
              accessibilityLabel={`${strings.session.load}, ${writeDecimal(load)} kg`}
              expanded={editingLoad}
              onPress={() => setEditingLoad((open) => !open)}
            />
            {rest > 0 ? (
              <Fact
                value={formatClock(rest)}
                label={strings.session.rest}
                icon="play"
                accessibilityLabel={`${strings.session.restStart}, ${formatClock(rest)}`}
                onPress={() => void store.restFor(exercise.id)}
              />
            ) : null}
          </View>

          {editingLoad ? (
            <View className="gap-3 pb-4 pt-1">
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
                <View className="flex-row justify-end">
                  <Button
                    label={(staleLoad === 1
                      ? strings.session.loadApplyOne
                      : strings.session.loadApply
                    ).replace('%s', writeDecimal(load))}
                    variant="secondary"
                    fullWidth={false}
                    onPress={() => store.changeLoad(exercise.id, load > 0 ? load : null)}
                  />
                </View>
              ) : null}
            </View>
          ) : null}

          <SetTable
            exercise={exercise}
            last={last}
            waiting={waiting}
            logging={exercise.status !== 'skipped' && (!planDone || addingExtra)}
            onEdit={(set) => {
              if (editing) {
                return;
              }
              setEditing(set);
              setSheet.current?.present();
            }}
          />

          {exercise.status === 'skipped' ? null : (
            <View className="flex-row items-center justify-between gap-4 pt-1">
              <LooseAction
                icon="undo"
                label={strings.session.undo}
                disabled={exercise.sets.length === 0}
                onPress={() => void store.undo(exercise.id)}
              />
              <LooseAction
                icon="debug-step-over"
                label={strings.session.skip}
                quiet
                onPress={askSkip}
              />
            </View>
          )}

          <View className="gap-6 pt-5">
            {exercise.cues.length > 0 ? (
              <View className="gap-2.5">
                <Label>{strings.session.cues}</Label>
                <View className="gap-2 rounded-lg bg-surface p-4">
                  {exercise.cues.map((cue) => (
                    <Body key={cue}>{cue}</Body>
                  ))}
                </View>
              </View>
            ) : null}

            <View className="gap-2.5">
              <Label>{strings.session.note}</Label>
              <TextInput
                accessibilityLabel={strings.session.note}
                value={note}
                onChangeText={setNote}
                onBlur={() => store.saveNote(exercise.id, note.trim())}
                placeholder={strings.session.notePlaceholder}
                placeholderTextColor={colors.textMuted}
                multiline
                style={{
                  minHeight: 88,
                  fontFamily: fontFamily.regular,
                  fontSize: typeScale.body.size,
                  color: colors.text,
                  textAlignVertical: 'top',
                }}
                className="rounded-md bg-surface px-4 py-3.5"
              />
            </View>

            <View className="rounded-lg bg-surface px-4">
              {exercise.videoUrl ? (
                <ListAction
                  icon="play-circle-outline"
                  label={strings.movement.video}
                  first
                  onPress={() => void WebBrowser.openBrowserAsync(exercise.videoUrl as string)}
                />
              ) : null}
              <ListAction
                icon="image-outline"
                label={strings.session.replaceImage}
                first={!exercise.videoUrl}
                busy={swapping}
                onPress={() => mediaSheet.current?.present()}
              />
              <ListAction
                icon="flag-outline"
                label={strings.issues.title}
                onPress={() => issueSheet.current?.present()}
              />
            </View>
          </View>
        </View>
      </AnimatedScrollView>

      <View
        className="gap-2.5 rounded-t-lg bg-surface px-5 pt-3"
        style={{ paddingBottom: insets.bottom + 14 }}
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
            <View className="flex-row items-center justify-between gap-4">
              <TextAction
                label={strings.session.rirSkip}
                tone="muted"
                onPress={() => setRated(false)}
              />
              {/* The last set used to throw the screen away with it, before its own rating
                  could be answered. Leaving is a tap now, and it waits however long. */}
              {planDone ? (
                <Button
                  label={strings.session.backToSession}
                  fullWidth={false}
                  onPress={backToSession}
                />
              ) : null}
            </View>
          </View>
        ) : exercise.status === 'skipped' ? (
          <Button
            label={strings.session.resume}
            variant="secondary"
            onPress={() => store.resume(exercise.id)}
          />
        ) : resting ? (
          <>
            <RestPanel
              rest={draft.rest}
              next={exercise.status === 'done' ? null : setLabel}
              onExtend={() => void store.extend(REST_EXTEND_SECONDS, exercise.id)}
              onSkip={() => void store.stopRest()}
              quiet={planDone}
            />
            {planDone ? (
              <Button label={strings.session.backToSession} onPress={backToSession} />
            ) : null}
          </>
        ) : planDone && !addingExtra ? (
          <>
            <Body className="pt-1">
              {strings.session.planDone.replace('%s', String(exercise.target.sets))}
            </Body>
            <View className="flex-row items-center justify-between gap-4">
              <TextAction label={extraLabel} onPress={() => setExtra(true)} />
              <Button
                label={strings.session.backToSession}
                fullWidth={false}
                onPress={backToSession}
              />
            </View>
          </>
        ) : (
          <>
            {byTime && holdStartedAt !== null ? (
              <>
                {asked}
                <HoldClock
                  startedAt={holdStartedAt}
                  // A hold to failure has no mark to pass, so nothing buzzes at the default.
                  targetSeconds={exercise.tracking === 'max_time' || value <= 0 ? null : value}
                />
              </>
            ) : (
              <ValueStepper
                value={value}
                onChange={setValue}
                unit={unit}
                label={unit}
                caption={asked}
              />
            )}

            {addingExtra ? (
              <View className="flex-row items-center justify-between gap-4">
                <TextAction
                  label={strings.session.backToSession}
                  tone="muted"
                  onPress={backToSession}
                />
                {logButton}
              </View>
            ) : (
              logButton
            )}

            {/* The clock is the way in; marking by hand stays for a hold already counted
                on a watch, and for giving up one that went wrong. */}
            {byTime ? (
              <Button
                label={holding ? strings.session.holdCancel : strings.session.holdManual}
                variant="ghost"
                size="md"
                onPress={() => (holding ? setHoldStartedAt(null) : log())}
              />
            ) : null}
          </>
        )}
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
