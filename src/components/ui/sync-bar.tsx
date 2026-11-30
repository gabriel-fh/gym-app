import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import NetInfo from '@react-native-community/netinfo';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSync } from '@/lib/sync';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

import { useBandSlot, useIsFirstBand } from './top-bands';
import { Caption } from './typography';

/**
 * The band only speaks when something is waiting: no network, or writes still in the
 * queue. A connected app with an empty queue says nothing, because a permanent green
 * light is noise.
 */
export function SyncBar() {
  const colors = useThemeColors();
  const pending = useSync((state) => state.pending);
  const failed = useSync((state) => state.failed);
  const flushing = useSync((state) => state.flushing);
  const refresh = useSync((state) => state.refresh);
  const flush = useSync((state) => state.flush);
  const insets = useSafeAreaInsets();

  const [online, setOnline] = useState(true);
  const visible = !online || pending > 0;
  const first = useIsFirstBand('sync');

  useBandSlot('sync', visible);

  useEffect(() => {
    refresh();

    return NetInfo.addEventListener((state) => {
      setOnline(Boolean(state.isConnected));
      refresh();
    });
  }, [refresh]);

  if (!visible) {
    return null;
  }

  // A refused row is the one thing here that needs me: sending again will not fix it on
  // its own, so it is named before the count of rows that are only waiting.
  const label = !online
    ? strings.settings.offline
    : failed > 0 && !flushing
      ? strings.settings.failed.replace('%s', String(failed))
      : strings.settings.pending.replace('%s', String(pending));

  return (
    // The inset sits on the wrapper: a touch inside the status bar never reaches a
    // button, so the button has to start below it.
    <View className="bg-surface-muted" style={{ paddingTop: first ? insets.top : 0 }}>
      <Pressable
        accessibilityRole={online ? 'button' : 'text'}
        accessibilityLabel={label}
        onPress={online ? () => void flush({ retryFailed: failed > 0 }) : undefined}
        className="flex-row items-center justify-center gap-2 px-5 py-1.5"
      >
        <MaterialCommunityIcons
          name={!online ? 'cloud-off-outline' : failed > 0 ? 'cloud-alert' : 'cloud-upload-outline'}
          size={15}
          color={failed > 0 && online ? colors.danger : colors.textMuted}
        />
        <Caption>{label}</Caption>
      </Pressable>
    </View>
  );
}
