import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import NetInfo from '@react-native-community/netinfo';
import * as Updates from 'expo-updates';
import { useEffect, useState } from 'react';
import { Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSessionStore } from '@/features/session/store';
import { useSync } from '@/lib/sync';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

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
  const training = useSessionStore((state) => state.draft !== null);
  const insets = useSafeAreaInsets();
  const { isUpdatePending } = Updates.useUpdates();

  const [online, setOnline] = useState(true);

  useEffect(() => {
    refresh();

    return NetInfo.addEventListener((state) => {
      setOnline(Boolean(state.isConnected));
      refresh();
    });
  }, [refresh]);

  if (online && pending === 0) {
    return null;
  }

  const label = online
    ? strings.settings.pending.replace('%s', String(pending))
    : strings.settings.offline;

  return (
    <Pressable
      accessibilityRole={online ? 'button' : 'text'}
      accessibilityLabel={label}
      onPress={online ? () => void flush() : undefined}
      // Whichever band is first pays for the status bar: alone, this one is first.
      style={{ paddingTop: training || isUpdatePending ? 6 : insets.top + 6 }}
      className="flex-row items-center justify-center gap-2 bg-surface-muted px-5 pb-1.5"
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
  );
}
