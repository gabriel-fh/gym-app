import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import * as Updates from 'expo-updates';
import { useEffect } from 'react';
import { AppState, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSessionStore } from '@/features/session/store';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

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

  if (!isUpdatePending || training) {
    return null;
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={strings.settings.updateReadyBar}
      onPress={() => void Updates.reloadAsync()}
      // Nothing sits above this band, so it is the one that pays for the status bar.
      style={{ paddingTop: insets.top + 8 }}
      className="flex-row items-center justify-center gap-2 bg-accent-fill px-5 pb-2 active:opacity-85"
    >
      <MaterialCommunityIcons name="arrow-down-circle-outline" size={15} color={colors.onAccent} />
      <Caption className="text-on-accent">{strings.settings.updateReadyBar}</Caption>
    </Pressable>
  );
}
