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

  const label = online
    ? strings.settings.pending.replace('%s', String(pending))
    : strings.settings.offline;

  return (
    // The inset sits on the wrapper: a touch inside the status bar never reaches a
    // button, so the button has to start below it.
    <View className="bg-surface-muted" style={{ paddingTop: first ? insets.top : 0 }}>
      <Pressable
        accessibilityRole={online ? 'button' : 'text'}
        accessibilityLabel={label}
        onPress={online ? () => void flush() : undefined}
        className="flex-row items-center justify-center gap-2 px-5 py-1.5"
      >
        <MaterialCommunityIcons
          name={online ? 'cloud-upload-outline' : 'cloud-off-outline'}
          size={15}
          color={colors.textMuted}
        />
        <Caption>
          {flushing ? strings.settings.pending.replace('%s', String(pending)) : label}
        </Caption>
      </Pressable>
    </View>
  );
}
