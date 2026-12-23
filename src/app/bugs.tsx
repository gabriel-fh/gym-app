import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Back } from '@/components/ui/back';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { Body, Caption, Label, Muted } from '@/components/ui/typography';
import { useSession } from '@/features/auth/session-provider';
import type { BugItem, BugSync } from '@/features/bugs/compose';
import { BugsSkeleton } from '@/features/bugs/bugs-skeleton';
import { BugEditSheet } from '@/features/bugs/edit-sheet';
import type { BugStatus } from '@/features/bugs/model';
import { screenName } from '@/features/bugs/screen-name';
import { editBug, reopenBug, retryNote, useBugReports } from '@/features/bugs/use-bug-reports';
import { useNoteBug } from '@/features/bugs/use-note-bug';
import { isWaiting } from '@/lib/is-waiting';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

const STATUS: Record<BugStatus, string> = {
  open: strings.bugs.statusOpen,
  fixed: strings.bugs.statusFixed,
  not_a_bug: strings.bugs.statusNotABug,
};

const SYNC: Record<Exclude<BugSync, 'synced'>, string> = {
  pending: strings.bugs.syncPending,
  temporary: strings.bugs.syncTemporary,
  rejected: strings.bugs.syncRejected,
};

function noted(item: BugItem): string {
  const when = new Date(item.captured_at);
  const label = Number.isNaN(when.getTime())
    ? item.captured_at
    : format(when, "d 'de' MMM, HH:mm", { locale: ptBR });
  return strings.bugs.notedOn.replace('%s', label);
}

function Row({ item, onPress }: { item: BugItem; onPress: () => void }) {
  const colors = useThemeColors();
  const sync = item.sync === 'synced' ? null : SYNC[item.sync];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={strings.bugs.edit}
      onPress={onPress}
      className="gap-2 rounded-lg bg-surface p-4 active:opacity-80"
    >
      <View className="flex-row items-center justify-between gap-3">
        <Label>{STATUS[item.status]}</Label>
        <Caption numberOfLines={1}>{screenName(item.route)}</Caption>
      </View>
      <Body numberOfLines={4}>{item.text}</Body>
      <Caption>{noted(item)}</Caption>
      {item.notice === 'reopenConflict' ? (
        <Caption numberOfLines={3}>{strings.bugs.reopenConflict}</Caption>
      ) : null}
      {item.status === 'fixed' && item.fixed_note ? (
        <Caption numberOfLines={2}>{item.fixed_note}</Caption>
      ) : null}
      {sync ? (
        <View className="flex-row items-center gap-1.5">
          <MaterialCommunityIcons
            name={item.sync === 'rejected' ? 'alert-circle-outline' : 'cloud-upload-outline'}
            size={15}
            color={item.sync === 'rejected' ? colors.danger : colors.textMuted}
          />
          <Caption className="flex-1">{sync}</Caption>
        </View>
      ) : null}
    </Pressable>
  );
}

/** Every bug noted, newest first, with what became of each. */
export default function BugsScreen() {
  const { session } = useSession();
  const userId = session?.user.id ?? null;
  const { items, query } = useBugReports(userId);
  const noteBug = useNoteBug();
  const sheet = useRef<BottomSheetModal>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const open = items.find((item) => item.id === openId) ?? null;

  // Paused is the network missing, which is neither loading nor an answer.
  const paused = query.fetchStatus === 'paused';
  const offline = items.length > 0 && (query.isError || paused);
  const waiting = items.length === 0 && isWaiting(query);
  const unread = items.length === 0 && (query.isError || (query.isPending && paused));

  return (
    <Screen title={strings.bugs.list} above={<Back />}>
      <Button
        label={strings.bugs.note}
        variant="secondary"
        size="md"
        fullWidth={false}
        onPress={() => noteBug?.()}
      />

      {offline ? <Caption>{strings.bugs.offline}</Caption> : null}

      {waiting ? <BugsSkeleton /> : null}

      {unread ? (
        <View className="gap-3">
          <Muted>{paused ? strings.common.offline : strings.bugs.loadError}</Muted>
          <Button
            label={strings.bugs.retry}
            variant="secondary"
            size="md"
            fullWidth={false}
            onPress={() => void query.refetch()}
          />
        </View>
      ) : null}

      {items.length === 0 && query.isSuccess ? (
        <EmptyState title={strings.bugs.empty} body={strings.bugs.emptyBody} />
      ) : null}

      {items.length > 0 ? (
        <View className="gap-3">
          {items.map((item) => (
            <Row
              key={item.id}
              item={item}
              onPress={() => {
                setOpenId(item.id);
                sheet.current?.present();
              }}
            />
          ))}
        </View>
      ) : null}

      {query.hasNextPage ? (
        <Button
          label={strings.bugs.more}
          variant="secondary"
          size="md"
          fullWidth={false}
          loading={query.isFetchingNextPage}
          onPress={() => void query.fetchNextPage()}
        />
      ) : null}

      <BugEditSheet
        ref={sheet}
        item={open}
        onSave={(text) => {
          if (userId && open) editBug(userId, open.id, text);
          sheet.current?.dismiss();
        }}
        onReopen={() => {
          if (userId && open) reopenBug(userId, open);
          sheet.current?.dismiss();
        }}
        onRetry={() => {
          if (userId && open) retryNote(userId, open.id);
          sheet.current?.dismiss();
        }}
        onClose={() => sheet.current?.dismiss()}
      />
    </Screen>
  );
}
