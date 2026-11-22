import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useBandSlot } from '@/components/ui/top-bands';
import { Caption } from '@/components/ui/typography';
import { formatClock } from '@/lib/duration';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { typeScale } from '@/theme/tokens';

import { read } from './rest-timer';
import { useSessionStore } from './store';

/**
 * A workout that is running does not stop because I left the screen. Going back is
 * going back, not quitting: the session keeps its clock and this bar is how it says so
 * from wherever I am in the app, and how I get back to it in one tap.
 *
 * While the rest is running the bar shows the rest instead of the session clock,
 * because that is the number with a deadline on it.
 */
export function SessionBar() {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const draft = useSessionStore((state) => state.draft);

  useBandSlot('session', draft !== null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  if (!draft) {
    return null;
  }

  const resting = draft.rest.status === 'running';
  const reading = read(draft.rest, now);
  const elapsed = Math.max(0, Math.round((now - new Date(draft.startedAt).getTime()) / 1000));

  const seconds = resting ? reading.remainingSeconds : elapsed;

  const clock = formatClock(seconds);

  return (
    // The status bar's inset is paid by the wrapper and never by the button: a touch
    // that lands up there belongs to the system, so a button reaching into it is dead.
    <View
      className="rounded-b-lg bg-accent-fill"
      style={{
        paddingTop: insets.top,
        elevation: 8,
        shadowColor: '#000',
        shadowOpacity: 0.12,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 4 },
      }}
    >
      {/* The bar runs under the system clock, which is dark on a light theme. */}
      <StatusBar style="light" />

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={strings.session.running}
        onPress={() => router.push('/session')}
        className="px-5 pb-2.5 pt-1.5 active:opacity-90"
      >
        <View className="flex-row items-center gap-3">
          <MaterialCommunityIcons
            name={resting ? 'timer-sand' : 'dumbbell'}
            size={18}
            color={colors.onAccent}
          />

          <Caption numberOfLines={1} className="flex-1 text-on-accent">
            {resting ? strings.session.restBetween : (draft.workoutName ?? strings.session.running)}
          </Caption>

          <Text
            style={{ fontSize: typeScale.body.size, fontVariant: ['tabular-nums'] }}
            className="font-semibold text-on-accent"
          >
            {clock}
          </Text>

          <MaterialCommunityIcons name="chevron-right" size={20} color={colors.onAccent} />
        </View>
      </Pressable>
    </View>
  );
}
