import { useSegments } from 'expo-router';
import { useImperativeHandle, useRef, type ComponentRef, type ReactNode, type Ref } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { useAnimatedKeyboard, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tabBarHeight } from '@/theme/tokens';

import { useAnyBand } from './top-bands';
import { Muted, ScreenTitle } from './typography';

/** What a page asks of the screen it scrolls in. */
export type ScreenHandle = {
  /** Scrolls down just enough to put the end of a block above the tab bar, never up. */
  reveal: (block: ComponentRef<typeof View>, animated: boolean) => void;
};

/** Air between a revealed block and the tab bar. */
const REVEAL_GAP = 16;

type Props = {
  handle?: Ref<ScreenHandle>;
  title?: string;
  subtitle?: string;
  children: ReactNode;
  /** Pinned within reach of the thumb, on a surface of its own so the page ends under it. */
  footer?: ReactNode;
  /** The footer sits on the page itself, for a field or for actions that bring no block. */
  plainFooter?: boolean;
  scroll?: boolean;
  /** Something that sits beside the title, such as the step counter. */
  headerRight?: ReactNode;
  /** The body takes the rest of the screen, for a page that scrolls on its own. */
  fill?: boolean;
  /** A stamp above the title, such as the brand lockup. */
  above?: ReactNode;
};

export function Screen({
  handle,
  title,
  subtitle,
  children,
  footer,
  plainFooter = false,
  scroll = true,
  headerRight,
  above,
  fill = false,
}: Props) {
  const insets = useSafeAreaInsets();
  const inTabs = useSegments()[0] === '(tabs)';
  // The tab bar floats, so the page has to end above it.
  const bottom = insets.bottom + (inTabs ? tabBarHeight : 0);

  /**
   * A band above the tabs has already spent the status bar's inset. Spending it twice
   * leaves a hole between the band and the title.
   */
  const banded = useAnyBand();
  const top = inTabs && banded ? 18 : insets.top + (above ? 12 : 28);

  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const offset = useRef(0);
  const viewport = useRef(0);

  useImperativeHandle(
    handle,
    () => ({
      reveal: (block, animated) => {
        const page = scroller.current?.getInnerViewRef();

        if (!page) {
          return;
        }
        block.measureLayout(page, (_x, y, _width, height) => {
          const end = y + height + REVEAL_GAP - (viewport.current - bottom);

          if (viewport.current > 0 && end > offset.current) {
            scroller.current?.scrollTo({ y: end, animated });
          }
        });
      },
    }),
    [bottom],
  );

  const header = title ? (
    <View className="gap-2 px-5 pb-6">
      {above ? <View className="pb-1">{above}</View> : null}
      <View className="flex-row items-start justify-between gap-4">
        <ScreenTitle className="flex-1">{title}</ScreenTitle>
        {headerRight}
      </View>
      {subtitle ? <Muted>{subtitle}</Muted> : null}
    </View>
  ) : null;

  const body = <View className={`gap-6 px-5 ${fill ? 'flex-1' : ''}`}>{children}</View>;

  /**
   * With edge to edge, Android stopped resizing the window for the keyboard, so a field
   * at the bottom of the screen ends up under it. The screen gives up exactly the height
   * the keyboard took, which is what puts the field back where I can see what I type.
   */
  const keyboard = useAnimatedKeyboard();
  const lift = useAnimatedStyle(() => ({ paddingBottom: keyboard.height.get() }));

  // With the keyboard up there is no tab bar to clear: the field sits right on it.
  const footerBottom = useAnimatedStyle(() => ({
    paddingBottom: keyboard.height.get() > 0 ? 14 : bottom + 14,
  }));

  return (
    <Animated.View className="flex-1 bg-background" style={lift}>
      {scroll ? (
        <ScrollView
          ref={scroller}
          onLayout={(event) => {
            viewport.current = event.nativeEvent.layout.height;
          }}
          onScroll={
            handle
              ? (event) => {
                  offset.current = event.nativeEvent.contentOffset.y;
                }
              : undefined
          }
          scrollEventThrottle={100}
          className="flex-1"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingTop: top, paddingBottom: bottom + 28 }}
        >
          {header}
          {body}
        </ScrollView>
      ) : (
        <View className="flex-1" style={{ paddingTop: top }}>
          {header}
          {body}
        </View>
      )}

      {/* Content scrolls up under the status bar; without a ground behind the clock, the
          clock sits on top of whatever card is passing. A band, when there is one, is that
          ground already. */}
      {scroll && !(inTabs && banded) ? (
        <View
          pointerEvents="none"
          className="absolute left-0 right-0 top-0 bg-background"
          style={{ height: insets.top }}
        />
      ) : null}

      {footer ? (
        <Animated.View
          className={`gap-2 px-5 pt-3 ${plainFooter ? 'bg-background' : 'rounded-t-lg bg-surface'}`}
          style={footerBottom}
        >
          {footer}
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}
