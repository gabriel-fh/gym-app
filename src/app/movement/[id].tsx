import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { format } from 'date-fns';
import { router, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import * as WebBrowser from 'expo-web-browser';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { AnimatedScrollView } from '@/components/ui/reacticx/templates/parallax-header';
import { Body, Caption, Label, Muted, ScreenTitle } from '@/components/ui/typography';
import { useSession } from '@/features/auth/session-provider';
import { useExerciseImage } from '@/features/exercises/exercise-image';
import { MovementMedia } from '@/features/exercises/movement-media';
import { MovementRestSkeleton, MovementSkeleton } from '@/features/exercises/movement-skeleton';
import { restShown } from '@/features/exercises/rest-shown';
import { useMovement } from '@/features/exercises/use-movement';
import { RECORD_UNIT } from '@/features/progress/history';
import { outingText } from '@/features/progress/outing-text';
import { useMovementHistory } from '@/features/progress/use-history';
import { usePlan, workoutOn } from '@/features/today/use-today';
import { writeDecimal } from '@/lib/decimal';
import { formatClock } from '@/lib/duration';
import { isWaiting } from '@/lib/is-waiting';
import { fromLocalDate, localDateToday } from '@/lib/local-date';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

/** The stills are portrait: a short header cuts off the head and the feet. */
const HEADER_IMAGE_HEIGHT = 340;

/** Enough to see where it is going without turning the page into a log. */
const OUTINGS_SHOWN = 3;

const CREDIT_LABEL = { animation: strings.movement.animationBy, image: strings.movement.imageBy };

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View accessible className="flex-1 rounded-md bg-surface-muted px-4 py-2.5">
      <Body numberOfLines={2} className="font-semibold" style={{ fontVariant: ['tabular-nums'] }}>
        {value}
      </Body>
      <Caption numberOfLines={1}>{label}</Caption>
    </View>
  );
}

/**
 * A movement read before or outside the workout: how it is done and what this day's
 * line asks of it. Recording sets stays in the session, where the day is being run.
 */
export default function MovementScreen() {
  // The id is the line of the workout the movement was opened from.
  const { id, workout, date } = useLocalSearchParams<{
    id: string;
    workout?: string;
    date?: string;
  }>();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { session } = useSession();
  const userId = session?.user.id;

  const movement = useMovement(userId, id);
  const plan = usePlan(userId);

  // The plan is on the phone already, so the name, the picture and the numbers of the
  // day show at once, even before the catalog answers or without signal.
  const planned =
    plan.data && workout
      ? (workoutOn(plan.data, workout, date || localDateToday())?.exercises.find(
          (entry) => entry.id === id,
        ) ?? null)
      : null;

  const data = movement.data;
  const history = useMovementHistory(userId, data?.exerciseId);
  const name = data?.name ?? planned?.name ?? '';
  // The catalog's answer is the fresher one; the plan's is there at once and offline.
  const imagePath = data ? (data.imagePath ?? null) : (planned?.imagePath ?? null);
  const imageUrl = imagePath ? null : (data?.imageUrl ?? planned?.imageUrl ?? null);
  const animationPath = data?.animationPath ?? null;
  const blur = useExerciseImage(imagePath, imageUrl);
  const credits = data?.credits ?? [];
  const rest = restShown({
    fromWorkout: Boolean(workout),
    planned,
    baseRest: data?.restSeconds,
  });

  const navHeight = insets.top + 52;
  const { height: windowHeight } = useWindowDimensions();

  const back = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={strings.common.back}
      onPress={() => router.back()}
      className="h-12 w-12 items-center justify-center rounded-md bg-surface-muted active:opacity-70"
    >
      <MaterialCommunityIcons name="chevron-left" size={26} color={colors.text} />
    </Pressable>
  );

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
          {name}
        </Body>
      </View>
    </View>
  );

  if (!data && !planned) {
    // Either source may still bring the movement: the plan knows it from the workout.
    if (isWaiting(movement) || (workout && isWaiting(plan))) {
      return (
        <View className="flex-1 overflow-hidden bg-background">
          <MovementSkeleton headerHeight={HEADER_IMAGE_HEIGHT} />
          <View className="absolute left-5" style={{ top: insets.top + 6 }}>
            {back}
          </View>
        </View>
      );
    }

    return (
      <View className="flex-1 gap-6 bg-background px-5" style={{ paddingTop: insets.top + 6 }}>
        {back}
        <Muted>{strings.movement.missing}</Muted>
        {movement.isError ? (
          <Button
            label={strings.common.tryAgain}
            variant="secondary"
            size="md"
            fullWidth={false}
            onPress={() => void movement.refetch()}
          />
        ) : null}
      </View>
    );
  }

  const video = data?.videoUrl ? (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={strings.movement.video}
      onPress={() => void WebBrowser.openBrowserAsync(data.videoUrl as string)}
      className="min-h-11 flex-row items-center gap-3 self-start active:opacity-60"
    >
      <MaterialCommunityIcons name="play-circle-outline" size={22} color={colors.text} />
      <Body className="font-medium">{strings.movement.video}</Body>
    </Pressable>
  ) : null;

  const equipment =
    data && data.equipment.length > 0
      ? data.equipment.map(capitalize).join(', ')
      : data
        ? strings.movement.noEquipment
        : null;

  return (
    <View className="flex-1 bg-background">
      <AnimatedScrollView
        headerMaxHeight={HEADER_IMAGE_HEIGHT}
        topBarHeight={navHeight}
        HeaderComponent={
          <MovementMedia
            animationPath={animationPath}
            ownAnimationPath={data?.ownAnimationPath}
            imagePath={imagePath}
            imageUrl={imageUrl}
            ownImage={data?.ownImage}
            height={HEADER_IMAGE_HEIGHT}
            label={name}
          />
        }
        HeaderNavbarComponent={
          <View style={{ paddingTop: insets.top + 6 }} className="px-5">
            {back}
          </View>
        }
        TopNavBarComponent={navBar}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
      >
        {/* The bar fades in with the scroll, so a short page has to scroll far enough to
            finish it: stopped halfway, the name sits on a see-through bar. */}
        <View style={{ minHeight: windowHeight - navHeight }} className="gap-6 px-5 pt-5">
          <ScreenTitle numberOfLines={3}>{name}</ScreenTitle>

          {planned || rest || equipment ? (
            <View className="gap-3">
              {planned || rest ? (
                <View className="flex-row gap-3">
                  {planned ? (
                    <Fact label={strings.movement.prescription} value={planned.prescription} />
                  ) : null}
                  {rest ? <Fact label={strings.movement.rest} value={formatClock(rest)} /> : null}
                </View>
              ) : null}
              {/* In a row like the two above: a flex-1 card alone in a column can collapse. */}
              {equipment ? (
                <View className="flex-row">
                  <Fact label={strings.movement.equipment} value={equipment} />
                </View>
              ) : null}
            </View>
          ) : null}

          {isWaiting(movement) ? <MovementRestSkeleton /> : null}

          {history?.best ? (
            <View className="gap-2">
              <Label>{strings.movement.history}</Label>
              <View className="rounded-lg bg-surface px-4 py-2">
                <View className="flex-row items-center justify-between gap-4 border-b border-border py-2">
                  <Body>{strings.movement.best}</Body>
                  <Body className="font-semibold" style={{ fontVariant: ['tabular-nums'] }}>
                    {`${writeDecimal(history.best.best)} ${RECORD_UNIT[history.best.unit]}`}
                  </Body>
                </View>
                {history.outings.slice(0, OUTINGS_SHOWN).map((outing) => (
                  <View
                    key={outing.sessionId}
                    className="flex-row items-baseline justify-between gap-4 py-2"
                  >
                    <Caption style={{ fontVariant: ['tabular-nums'] }}>
                      {format(fromLocalDate(outing.date), 'dd/MM')}
                    </Caption>
                    <Body
                      className="min-w-0 flex-1 text-right"
                      style={{ fontVariant: ['tabular-nums'] }}
                    >
                      {outingText(outing)}
                    </Body>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {data?.notes ? (
            <View className="gap-2">
              <Label>{strings.movement.lineNotes}</Label>
              <Body>{data.notes}</Body>
            </View>
          ) : null}

          {data && data.cues.length > 0 ? (
            <View className="gap-2">
              <Label>{strings.session.cues}</Label>
              <View
                className={`gap-2 rounded-lg bg-surface px-4 pt-4 ${video ? 'pb-1.5' : 'pb-4'}`}
              >
                {data.cues.map((cue) => (
                  <Body key={cue}>{cue}</Body>
                ))}
                {video}
              </View>
            </View>
          ) : (
            video
          )}

          {data?.description ? (
            <View className="gap-2">
              <Label>{strings.movement.about}</Label>
              <Body>{data.description}</Body>
            </View>
          ) : null}

          {data?.note ? (
            <View className="gap-2">
              <Label>{strings.movement.myNote}</Label>
              <Body>{data.note}</Body>
            </View>
          ) : null}

          {credits.length > 0 ? (
            <View className="gap-1.5">
              <Caption>{strings.movement.credits}</Caption>
              {credits.map((credit) => (
                <Pressable
                  key={credit.kind}
                  accessibilityRole={credit.url ? 'link' : undefined}
                  disabled={!credit.url}
                  onPress={() => void WebBrowser.openBrowserAsync(credit.url as string)}
                  className="min-h-11 justify-center active:opacity-70"
                >
                  <Muted>
                    {CREDIT_LABEL[credit.kind]}: {credit.text}
                  </Muted>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      </AnimatedScrollView>
    </View>
  );
}
