import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetScrollView,
  type BottomSheetBackdropProps,
} from '@gorhom/bottom-sheet';
import { useQueryClient } from '@tanstack/react-query';
import { format, isSameYear, isToday } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { forwardRef, useCallback, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { Body, Caption, Headline } from '@/components/ui/typography';
import { useSession } from '@/features/auth/session-provider';
import { isWaiting } from '@/lib/is-waiting';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { radius } from '@/theme/tokens';

import { ThreadsSkeleton } from './coach-skeleton';
import {
  confirmThread,
  currentThread,
  openThread,
  startNewThread,
  useCurrentThread,
} from './current-thread';
import { deleteCoachThread, useCoachThreads, type CoachThread } from './use-coach';

function when(at: string): string {
  const date = new Date(at);

  if (isToday(date)) {
    return format(date, 'HH:mm');
  }

  return format(date, isSameYear(date, new Date()) ? "d 'de' MMM" : "d 'de' MMM 'de' yyyy", {
    locale: ptBR,
  });
}

type RowProps = {
  thread: CoachThread;
  current: boolean;
  onOpen: () => void;
  onDelete: () => void;
};

function ThreadRow({ thread, current, onOpen, onDelete }: RowProps) {
  const colors = useThemeColors();

  return (
    <View className="flex-row items-center gap-2">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={thread.title}
        accessibilityState={{ selected: current }}
        onPress={onOpen}
        className={`min-h-14 flex-1 justify-center gap-0.5 rounded-md px-3.5 py-2.5 active:opacity-70 ${
          current ? 'bg-surface-muted' : ''
        }`}
      >
        <Body numberOfLines={1} className={current ? 'font-medium' : ''}>
          {thread.title}
        </Body>
        <Caption>
          {current
            ? `${when(thread.lastMessageAt)}, ${strings.coach.current}`
            : when(thread.lastMessageAt)}
        </Caption>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${strings.coach.deleteThread}: ${thread.title}`}
        onPress={onDelete}
        hitSlop={6}
        className="h-11 w-11 items-center justify-center rounded-full active:opacity-60"
      >
        <MaterialCommunityIcons name="trash-can-outline" size={20} color={colors.textMuted} />
      </Pressable>
    </View>
  );
}

/** Every conversation, the last one spoken in first: open one, or delete it. */
export const ThreadsSheet = forwardRef<BottomSheetModal>(function ThreadsSheet(_props, ref) {
  const { session } = useSession();
  const userId = session?.user.id;
  const colors = useThemeColors();
  const client = useQueryClient();
  const { query, threads } = useCoachThreads(userId);
  const current = useCurrentThread();
  const [failed, setFailed] = useState(false);

  const close = () => (ref && 'current' in ref ? ref.current?.dismiss() : undefined);

  const backdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.4} />
    ),
    [],
  );

  const remove = (thread: CoachThread) => {
    Alert.alert(strings.coach.deleteTitle, strings.coach.deleteBody, [
      { text: strings.common.cancel, style: 'cancel' },
      {
        text: strings.coach.delete,
        style: 'destructive',
        onPress: () => {
          setFailed(false);
          deleteCoachThread(thread.id)
            .then(() => {
              confirmThread(thread.id);
              // Read now, not when the delete was asked: another may have opened meanwhile.
              if (thread.id === currentThread()) {
                startNewThread();
              }
              client.removeQueries({ queryKey: ['coach', userId, thread.id] });
              return client.invalidateQueries({ queryKey: ['coach-threads', userId] });
            })
            .catch(() => setFailed(true));
        },
      },
    ]);
  };

  const list = threads;

  return (
    <Sheet
      ref={ref}
      enablePanDownToClose
      snapPoints={['70%']}
      enableDynamicSizing={false}
      backdropComponent={backdrop}
      backgroundStyle={{ backgroundColor: colors.surface, borderRadius: radius.lg }}
      handleIndicatorStyle={{ backgroundColor: colors.border }}
    >
      <BottomSheetScrollView>
        <View className="gap-4 px-5 pb-10 pt-2">
          <Headline>{strings.coach.threads}</Headline>

          {failed ? <Caption className="text-danger">{strings.coach.deleteFailed}</Caption> : null}

          {isWaiting(query) ? (
            <ThreadsSkeleton />
          ) : !query.data ? (
            <View className="gap-4">
              <Caption>{strings.coach.threadsFailed}</Caption>
              <Button
                label={strings.common.tryAgain}
                variant="secondary"
                size="md"
                fullWidth={false}
                onPress={() => void query.refetch()}
              />
            </View>
          ) : list.length === 0 ? (
            <Caption>{strings.coach.noThreads}</Caption>
          ) : null}

          <View className="gap-1">
            {list.map((thread) => (
              <ThreadRow
                key={thread.id}
                thread={thread}
                current={thread.id === current}
                onOpen={() => {
                  openThread(thread.id);
                  close();
                }}
                onDelete={() => remove(thread)}
              />
            ))}
          </View>

          {query.hasNextPage ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => void query.fetchNextPage()}
              disabled={query.isFetchingNextPage}
              className="min-h-11 items-center justify-center active:opacity-60"
            >
              <Caption>{strings.coach.moreThreads}</Caption>
            </Pressable>
          ) : null}
        </View>
      </BottomSheetScrollView>
    </Sheet>
  );
});
