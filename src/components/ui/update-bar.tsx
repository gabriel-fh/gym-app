import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import * as Updates from 'expo-updates';
import { useEffect } from 'react';
import { AppState, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSessionStore } from '@/features/session/store';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

import { useBandSlot, useIsFirstBand } from './top-bands';
import { Caption } from './typography';

/**
 * An update that is downloaded and waiting. The app restarts only when I say so: a
 * reload in the middle of a set would throw away nothing, because the session lives in
 * storage, but it would still take the screen away from someone holding a bar.
 *
 * It is a band and not a floating toast on purpose. A toast appears over the content,
 * steals the tap I was about to make and then disappears before I can read it.
 */
export function UpdateBar() {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const training = useSessionStore((state) => state.draft !== null);
  const { isUpdatePending } = Updates.useUpdates();
  const visible = isUpdatePending && !training;
  const first = useIsFirstBand('update');

  useBandSlot('update', visible);

  // Coming back to the app is the moment to look: otherwise the only check is at a cold
  // start, and an app that is never killed never sees an update.
  useEffect(() => {
    if (!Updates.isEnabled) {
      return;
    }

    const look = async () => {
      try {
        const result = await Updates.checkForUpdateAsync();

        if (result.isAvailable) {
          await Updates.fetchUpdateAsync();
        }
      } catch {
        // Offline, or the server said no. The band simply does not appear.
      }
    };

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void look();
      }
    });

    return () => subscription.remove();
  }, []);

  if (!visible) {
    return null;
  }

  return (
    // The inset belongs to this wrapper and not to the button: a touch that lands in the
    // status bar belongs to the system, so a button that reaches up there never fires.
    <View className="bg-accent-fill" style={{ paddingTop: first ? insets.top : 0 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={strings.settings.updateReadyBar}
        onPress={() => void Updates.reloadAsync()}
        className="flex-row items-center justify-center gap-2 px-5 py-2.5 active:opacity-85"
      >
        <MaterialCommunityIcons
          name="arrow-down-circle-outline"
          size={15}
          color={colors.onAccent}
        />
        <Caption className="text-on-accent">{strings.settings.updateReadyBar}</Caption>
      </Pressable>
    </View>
  );
}
