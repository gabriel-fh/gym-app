import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useRef, useState } from 'react';
import { FlatList, Modal, Pressable, View } from 'react-native';
import {
  GestureDetector,
  GestureHandlerRootView,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDecay,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { TextAction } from '@/components/ui/text-action';
import { Caption, Headline } from '@/components/ui/typography';
import type { BodyPhoto } from '@/features/diet/own-photo';
import { DietImage } from '@/features/diet/photos';
import { fill } from '@/features/diet/words';
import { useReduceMotion } from '@/lib/reduce-motion';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

import { MAX_ZOOM, reach, TAP_ZOOM, within, zoomTo, type Size } from './zoom';

const SETTLE = { duration: 220, easing: Easing.bezier(0.23, 1, 0.32, 1) };
/** Closer to its own size than this, the photo goes back to it. */
const NEARLY_WHOLE = 1.05;

type PageProps = {
  photo: BodyPhoto;
  label: string;
  size: Size;
  active: boolean;
  /** Zoomed in, a drag moves the photo and no longer turns the page. */
  zoomed: boolean;
  /** The path of the photo zoomed in, or null once it is back to its own size. */
  onZoom: (path: string | null) => void;
};

function PhotoPage({ photo, label, size, active, zoomed, onZoom }: PageProps) {
  const { path } = photo;
  const scale = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const ratio = useSharedValue(3 / 4);
  const start = useSharedValue({ scale: 1, x: 0, y: 0, fromX: 0, fromY: 0 });

  useEffect(() => {
    if (!active) {
      scale.set(1);
      x.set(0);
      y.set(0);
    }
  }, [active, scale, x, y]);

  const pinch = usePinchGesture({
    onActivate: (event) => {
      'worklet';
      start.set({
        scale: scale.get(),
        x: x.get(),
        y: y.get(),
        fromX: event.focalX - size.width / 2,
        fromY: event.focalY - size.height / 2,
      });
    },
    onUpdate: (event) => {
      'worklet';
      // With one finger lifted the middle of the pinch jumps to the one that stayed.
      if (event.numberOfPointers < 2) {
        return;
      }
      const from = start.get();
      const next = within(from.scale * event.scale, 1, MAX_ZOOM);
      const to = zoomTo(
        from,
        next,
        { x: from.fromX, y: from.fromY },
        { x: event.focalX - size.width / 2, y: event.focalY - size.height / 2 },
      );
      const most = reach(size, ratio.get(), next);
      scale.set(next);
      x.set(within(to.x, -most.x, most.x));
      y.set(within(to.y, -most.y, most.y));
    },
    onDeactivate: () => {
      'worklet';
      const whole = scale.get() < NEARLY_WHOLE;
      if (whole) {
        scale.set(withTiming(1, SETTLE));
        x.set(withTiming(0, SETTLE));
        y.set(withTiming(0, SETTLE));
      }
      scheduleOnRN(onZoom, whole ? null : path);
    },
  });

  const pan = usePanGesture({
    enabled: zoomed,
    maxPointers: 1,
    onActivate: () => {
      'worklet';
      start.set({ scale: scale.get(), x: x.get(), y: y.get(), fromX: 0, fromY: 0 });
    },
    onUpdate: (event) => {
      'worklet';
      const from = start.get();
      const most = reach(size, ratio.get(), scale.get());
      x.set(within(from.x + event.translationX, -most.x, most.x));
      y.set(within(from.y + event.translationY, -most.y, most.y));
    },
    onDeactivate: (event) => {
      'worklet';
      if (event.canceled) {
        return;
      }
      const most = reach(size, ratio.get(), scale.get());
      x.set(withDecay({ velocity: event.velocityX, clamp: [-most.x, most.x] }));
      y.set(withDecay({ velocity: event.velocityY, clamp: [-most.y, most.y] }));
    },
  });

  const doubleTap = useTapGesture({
    numberOfTaps: 2,
    onActivate: (event) => {
      'worklet';
      const zoomIn = scale.get() < NEARLY_WHOLE;
      const next = zoomIn ? TAP_ZOOM : 1;
      const to = zoomTo({ scale: 1, x: 0, y: 0 }, next, {
        x: event.x - size.width / 2,
        y: event.y - size.height / 2,
      });
      const most = reach(size, ratio.get(), next);
      scale.set(withTiming(next, SETTLE));
      x.set(withTiming(within(to.x, -most.x, most.x), SETTLE));
      y.set(withTiming(within(to.y, -most.y, most.y), SETTLE));
      scheduleOnRN(onZoom, zoomIn ? path : null);
    },
  });

  const gesture = useSimultaneousGestures(pinch, pan, doubleTap);

  const moved = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: scale.get() }],
  }));

  return (
    <GestureDetector gesture={gesture}>
      <View style={size} className="overflow-hidden" collapsable={false}>
        <Animated.View style={[size, moved]}>
          <DietImage
            path={path}
            label={label}
            mark="image-outline"
            fit="contain"
            onRatio={(value) => ratio.set(value)}
          />
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

function Turn({
  icon,
  label,
  disabled,
  onPress,
}: {
  icon: 'chevron-left' | 'chevron-right';
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className={`h-14 w-14 items-center justify-center rounded-md ${
        disabled ? 'opacity-40' : 'bg-surface-muted active:opacity-70'
      }`}
    >
      <MaterialCommunityIcons name={icon} size={28} color={colors.text} />
    </Pressable>
  );
}

type Props = {
  photos: readonly BodyPhoto[];
  /** The photo that was touched, the first one shown. */
  first: number;
  monthLabel: (month: string) => string;
  deleting: boolean;
  deleteFailed: boolean;
  onDelete: (photo: BodyPhoto) => void;
  /** Another photo came up, so what was said about the last one no longer holds. */
  onTurn: () => void;
  onClose: () => void;
};

/** The photos over the whole screen: swiped or stepped through, and zoomed into. */
export function PhotoViewer({
  photos,
  first,
  monthLabel,
  deleting,
  deleteFailed,
  onDelete,
  onTurn,
  onClose,
}: Props) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const still = useReduceMotion();
  const pager = useRef<FlatList<BodyPhoto>>(null);
  const [size, setSize] = useState<Size | null>(null);
  const [index, setIndex] = useState(first);
  const [zoomedPath, setZoomedPath] = useState<string | null>(null);

  // Deleting the last one leaves the one before it on the screen.
  const last = photos.length - 1;
  const at = Math.min(index, last);
  const photo = photos[at];
  const zoomed = photo !== undefined && zoomedPath === photo.path;

  // The list stays where the deleted page was, which is past its new end.
  useEffect(() => {
    if (last >= 0 && index > last) {
      pager.current?.scrollToIndex({ index: last, animated: false });
    }
  }, [index, last]);

  if (!photo) {
    return null;
  }

  const month = photos.filter((other) => other.month === photo.month);

  const settle = (next: number) => {
    if (next !== at && next >= 0 && next < photos.length) {
      setIndex(next);
      setZoomedPath(null);
      onTurn();
    }
  };

  const turn = (next: number) => {
    settle(next);
    pager.current?.scrollToIndex({ index: next, animated: !still });
  };

  return (
    <Modal
      visible
      animationType={still ? 'none' : 'fade'}
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      {/* A modal is a window of its own, outside the root the gestures were set up in. */}
      <GestureHandlerRootView style={{ flex: 1 }}>
        <View
          className="flex-1 bg-background"
          style={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 }}
        >
          <View className="flex-row items-center justify-between gap-4 pb-3 pl-5 pr-3">
            <View className="min-w-0 flex-1">
              <Headline>{monthLabel(photo.month)}</Headline>
              <Caption accessibilityLiveRegion="polite">
                {fill(strings.focus.photoOf, month.indexOf(photo) + 1, month.length)}
              </Caption>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={strings.common.close}
              onPress={onClose}
              className="h-12 w-12 items-center justify-center rounded-md active:opacity-60"
            >
              <MaterialCommunityIcons name="close" size={26} color={colors.text} />
            </Pressable>
          </View>

          <View
            testID="photo-pager"
            className="flex-1"
            onLayout={({ nativeEvent: { layout } }) =>
              setSize({ width: layout.width, height: layout.height })
            }
          >
            {size ? (
              <FlatList
                ref={pager}
                testID="photo-pages"
                data={photos}
                horizontal
                pagingEnabled
                scrollEnabled={!zoomed}
                showsHorizontalScrollIndicator={false}
                keyExtractor={(item) => item.path}
                initialScrollIndex={first}
                initialNumToRender={1}
                maxToRenderPerBatch={2}
                // The photo on each side is ready before it is turned to, and no more.
                windowSize={3}
                getItemLayout={(_, item) => ({
                  length: size.width,
                  offset: size.width * item,
                  index: item,
                })}
                onMomentumScrollEnd={({ nativeEvent }) =>
                  settle(Math.round(nativeEvent.contentOffset.x / size.width))
                }
                extraData={`${at} ${zoomed}`}
                renderItem={({ item, index: own }) => (
                  <PhotoPage
                    photo={item}
                    label={monthLabel(item.month)}
                    size={size}
                    active={own === at}
                    zoomed={zoomed && own === at}
                    onZoom={setZoomedPath}
                  />
                )}
              />
            ) : null}
          </View>

          <View className="px-5 pt-3">
            <View className="flex-row items-center justify-between gap-4">
              <Turn
                icon="chevron-left"
                label={strings.focus.previousPhoto}
                disabled={at === 0}
                onPress={() => turn(at - 1)}
              />
              <TextAction
                label={strings.focus.deletePhoto}
                tone="danger"
                disabled={deleting}
                onPress={() => onDelete(photo)}
              />
              <Turn
                icon="chevron-right"
                label={strings.focus.nextPhoto}
                disabled={at === photos.length - 1}
                onPress={() => turn(at + 1)}
              />
            </View>
            {deleteFailed ? (
              <Caption accessibilityLiveRegion="polite" className="pt-1 text-center text-danger">
                {strings.focus.deletePhotoFailed}
              </Caption>
            ) : null}
          </View>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}
