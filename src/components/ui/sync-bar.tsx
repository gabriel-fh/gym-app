import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import NetInfo from '@react-native-community/netinfo';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { describeConflict } from '@/features/sync/conflict-text';
import { useSync } from '@/lib/sync';
import { conflicts, resolveConflict, type SyncOperation } from '@/lib/sync-queue';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

import { useBandSlot, useIsFirstBand } from './top-bands';
import { Caption } from './typography';

/** Longer than a write takes to be sent with signal, so an ordinary mark never shows it. */
const WAITING_MS = 6000;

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
  const client = useQueryClient();

  const [online, setOnline] = useState(true);
  // Every mark waits a moment to be sent. Showing the band for it pushed the whole screen
  // down and back up at each tap of a list, so with signal it waits to see if it is stuck.
  const [stuck, setStuck] = useState(false);
  const waiting = pending > 0;
  useEffect(() => {
    if (!waiting) {
      return;
    }
    const timer = setTimeout(() => setStuck(true), WAITING_MS);
    return () => {
      clearTimeout(timer);
      setStuck(false);
    };
  }, [waiting]);
  const visible = !online || failed > 0 || (waiting && stuck);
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

  // Conflicts are refused rows too, so the count of failures is enough to know when to look.
  const choices = failed > 0 ? conflicts().length : 0;

  /** One conflict at a time, then the next, until none is left. */
  const ask = (operation: SyncOperation) => {
    const next = () => {
      refresh();
      const [first] = conflicts();
      if (first) {
        ask(first);
      }
    };

    Alert.alert(strings.sync.conflictTitle, describeConflict(operation), [
      {
        text: strings.sync.keepServer,
        onPress: () => {
          resolveConflict(operation, 'server');
          // What the screens hold came with my edit laid over it: read the server again.
          void client.invalidateQueries();
          next();
        },
      },
      {
        text: strings.sync.keepMine,
        onPress: () => {
          resolveConflict(operation, 'mine');
          next();
        },
      },
    ]);
  };

  const press = () => {
    const [first] = conflicts();
    if (first) {
      ask(first);
      return;
    }
    void flush({ retryFailed: failed > 0 });
  };

  // A refused row is the one thing here that needs me: sending again will not fix it on
  // its own, so it is named before the count of rows that are only waiting.
  // A conflict asks for a choice, not a retry, so it is named first.
  const label = !online
    ? strings.settings.offline
    : choices > 0 && !flushing
      ? strings.sync.conflicts.replace('%s', String(choices))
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
        onPress={online ? press : undefined}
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
