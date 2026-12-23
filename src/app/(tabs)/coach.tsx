import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useQueryClient } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { Body, Caption, Muted } from '@/components/ui/typography';
import { useSession } from '@/features/auth/session-provider';
import { MAX_QUESTION, askCoach } from '@/features/coach/ask';
import { ConversationSkeleton, QuestionsSkeleton } from '@/features/coach/coach-skeleton';
import { Conversation } from '@/features/coach/conversation';
import {
  confirmThread,
  isNewThread,
  startNewThread,
  useCurrentThread,
} from '@/features/coach/current-thread';
import { questionsOf } from '@/features/coach/questions';
import { ThreadsSheet } from '@/features/coach/threads-sheet';
import { unstored, type Sent } from '@/features/coach/sent';
import { useCoach, useCoachThreads } from '@/features/coach/use-coach';
import { useDictation } from '@/features/coach/use-dictation';
import { useReading } from '@/features/coach/use-reading';
import { useProgress } from '@/features/progress/use-progress';
import { haptics } from '@/lib/haptics';
import { isWaiting } from '@/lib/is-waiting';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { fontFamily, typeScale } from '@/theme/tokens';

export default function CoachScreen() {
  const { session } = useSession();
  const colors = useThemeColors();
  const client = useQueryClient();
  const userId = session?.user.id;
  const threadId = useCurrentThread();
  const history = useCoach(userId, threadId);
  const { threads } = useCoachThreads(userId);
  const thread = threads.find((entry) => entry.id === threadId) ?? null;
  const list = useRef<BottomSheetModal>(null);
  // The question that got no answer, with its send id: sent again unchanged to the same
  // conversation, it is the same send, and an answer stored meanwhile is not paid twice.
  const retry = useRef<{ question: string; threadId: string; sendId: string } | null>(null);

  const [text, setText] = useState('');
  // Questions sent and answers as they arrive, shown at once and only where they were
  // asked. Each turn gives way to its stored copy when that one is read, not before.
  const [sent, setSent] = useState<Sent[]>([]);
  const [askingId, setAsking] = useState<string | null>(null);
  const asking = askingId !== null;
  const [failure, setFailure] = useState<{ text: string; threadId: string } | null>(null);

  const dictation = useDictation({ write: setText });
  const reading = useReading();

  // The ring under the button breathes with the voice, so it is clear the microphone
  // is hearing something and not just lit.
  const pulse = useSharedValue(0);

  useEffect(() => {
    pulse.set(withTiming(dictation.level, { duration: 180, reduceMotion: ReduceMotion.System }));
  }, [dictation.level, pulse]);

  const ring = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + pulse.get() * 0.5 }],
    opacity: 0.2 + pulse.get() * 0.25,
  }));

  const messages = history.messages;
  const empty = text.trim().length === 0;

  const send = async () => {
    const question = text.trim();

    if (!question || asking) {
      return;
    }

    // Said here, with the question still in the field to cut, not after it is gone.
    if (question.length > MAX_QUESTION) {
      setFailure({ text: strings.coach.tooLong, threadId });
      return;
    }

    // The answer belongs to the conversation it was asked in, even if another opens meanwhile.
    const asked = threadId;
    const again = retry.current;
    const sendId =
      again && again.question === question && again.threadId === asked
        ? again.sendId
        : randomUUID();
    retry.current = { question, threadId: asked, sendId };

    const entry: Sent = { question, sendId, threadId: asked, userId, answer: '', origin: null };
    const stored = messages;

    haptics.send();
    setText('');
    setSent((current) => [
      // What is already stored here is dropped; the rest stays until it is.
      ...current.filter((other) => {
        if (other.sendId === sendId) {
          return false;
        }
        if (other.threadId !== asked || other.userId !== userId) {
          return true;
        }
        const left = unstored(other, stored);
        return left.question || left.answer;
      }),
      entry,
    ]);
    setFailure(null);
    setAsking(sendId);

    let answered = false;

    try {
      await askCoach(
        question,
        { threadId: asked, sendId, newThread: isNewThread(asked) },
        (chunk) => {
          if (!answered) {
            answered = true;
            haptics.confirm();
          }
          setSent((current) =>
            current.map((other) =>
              other.sendId === sendId ? { ...other, answer: other.answer + chunk } : other,
            ),
          );
        },
        (origin) =>
          setSent((current) =>
            current.map((other) => (other.sendId === sendId ? { ...other, origin } : other)),
          ),
      );
      retry.current = null;
      confirmThread(asked);
    } catch (error) {
      haptics.fail();
      setFailure({
        text: error instanceof Error ? error.message : strings.coach.failed,
        threadId: asked,
      });
      setSent((current) => current.filter((other) => other.sendId !== sendId));
      // A question that got no answer comes back to the field, unless something new was
      // typed meanwhile.
      setText((current) => (current.trim() ? current : question));
    } finally {
      setAsking(null);
      // A failed read leaves what was shown in place until a later one brings the turns.
      await Promise.all([
        client.invalidateQueries({ queryKey: ['coach', userId, asked] }),
        client.invalidateQueries({ queryKey: ['coach-threads', userId] }),
      ]).catch(() => undefined);
    }
  };

  const shown = sent
    .filter((entry) => entry.threadId === threadId && entry.userId === userId)
    .map((entry) => ({ entry, left: unstored(entry, messages) }))
    .filter(({ entry, left }) => left.question || (left.answer && entry.answer));
  const waiting = sent.find(
    (entry) => entry.sendId === askingId && entry.threadId === threadId && entry.userId === userId,
  );
  const failed = failure && failure.threadId === threadId ? failure.text : null;

  const field = (
    <View className="gap-1.5">
      {failed ? (
        <Caption accessibilityLiveRegion="polite" className="text-danger">
          {failed}
        </Caption>
      ) : null}
      {dictation.listening ? <Caption>{strings.coach.dictating}</Caption> : null}
      {dictation.error ? (
        <Caption accessibilityLiveRegion="polite" className="text-danger">
          {dictation.error}
        </Caption>
      ) : null}

      {/* As wide as the tab bar under it, which stands closer to the edge than the page. */}
      <View className="-mx-1 flex-row items-end gap-0.5 rounded-lg bg-surface py-1.5 pl-4 pr-1.5">
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={strings.coach.placeholder}
          placeholderTextColor={colors.textMuted}
          accessibilityLabel={strings.coach.placeholder}
          editable={!dictation.listening}
          multiline
          style={{
            flex: 1,
            minHeight: 44,
            maxHeight: 140,
            paddingHorizontal: 0,
            paddingVertical: 11,
            color: colors.text,
            fontFamily: fontFamily.regular,
            fontSize: typeScale.body.size,
          }}
        />

        {dictation.listening ? (
          <View className="h-11 w-11 items-center justify-center">
            <Animated.View
              pointerEvents="none"
              className="absolute h-11 w-11 rounded-md bg-accent-fill"
              style={ring}
            />

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={strings.coach.stopDictating}
              onPress={dictation.stop}
              className="h-11 w-11 items-center justify-center rounded-md bg-accent-fill active:opacity-85"
            >
              <MaterialCommunityIcons name="stop" size={22} color={colors.onAccent} />
            </Pressable>
          </View>
        ) : (
          <>
            {dictation.available ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={strings.coach.dictate}
                accessibilityState={{ disabled: asking }}
                onPress={() => void dictation.start(text)}
                disabled={asking}
                className="h-11 w-11 items-center justify-center rounded-md active:opacity-60"
                style={{ opacity: asking ? 0.4 : 1 }}
              >
                <MaterialCommunityIcons name="microphone" size={22} color={colors.textMuted} />
              </Pressable>
            ) : null}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={strings.coach.send}
              accessibilityState={{ disabled: asking || empty }}
              onPress={send}
              disabled={asking || empty}
              className={`h-11 w-11 items-center justify-center rounded-md ${
                asking || empty ? 'bg-background' : 'bg-accent-fill active:opacity-85'
              }`}
            >
              <MaterialCommunityIcons
                name="arrow-up"
                size={22}
                color={asking || empty ? colors.textMuted : colors.onAccent}
              />
            </Pressable>
          </>
        )}
      </View>
    </View>
  );

  const nothing = messages.length === 0 && shown.length === 0;
  // A conversation started here is known to be empty. A saved one that was not read yet is
  // not: it waits, or says it did not open, and never offers a blank page.
  const unread = nothing && !isNewThread(threadId) && history.query.data === undefined;
  const loading = unread && isWaiting(history.query);
  const blank = nothing && !unread;
  // Only a new conversation needs the numbers the ready questions come from.
  const progress = useProgress(blank ? userId : undefined);
  const questions = progress.data?.phase ? questionsOf(progress.data) : [];

  const actions = (
    <View className="-mr-2.5 -mt-1.5 flex-row items-center">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={strings.coach.threads}
        accessibilityState={{ disabled: asking }}
        onPress={() => list.current?.present()}
        disabled={asking}
        className="h-11 w-11 items-center justify-center rounded-full active:opacity-60"
        style={{ opacity: asking ? 0.55 : 1 }}
      >
        <MaterialCommunityIcons
          name="history"
          size={24}
          color={asking ? colors.textMuted : colors.text}
        />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={strings.coach.newThread}
        accessibilityState={{ disabled: asking || blank }}
        onPress={() => {
          setFailure(null);
          startNewThread();
        }}
        disabled={asking || blank}
        className="h-11 w-11 items-center justify-center rounded-full active:opacity-60"
        style={{ opacity: asking || blank ? 0.55 : 1 }}
      >
        <MaterialCommunityIcons
          name="square-edit-outline"
          size={22}
          color={asking || blank ? colors.textMuted : colors.text}
        />
      </Pressable>
    </View>
  );

  return (
    <Screen
      title={strings.tabs.coach}
      headerRight={actions}
      scroll={false}
      fill
      footer={field}
      plainFooter
    >
      {loading ? (
        <View className="flex-1 overflow-hidden">
          <ConversationSkeleton />
        </View>
      ) : unread ? (
        <View className="flex-1 gap-4">
          <Muted>{strings.coach.loadFailed}</Muted>
          <Button
            label={strings.common.tryAgain}
            variant="secondary"
            size="md"
            fullWidth={false}
            onPress={() => void history.query.refetch()}
          />
        </View>
      ) : blank ? (
        <ScrollView
          className="-mx-1 flex-1"
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: 'space-between',
            gap: 24,
            paddingBottom: 4,
          }}
        >
          <View className="px-1">
            <EmptyState title={strings.coach.empty} body={strings.coach.emptyHint} />
          </View>

          {isWaiting(progress) ? (
            <QuestionsSkeleton />
          ) : questions.length > 0 ? (
            <View className="overflow-hidden rounded-lg bg-surface">
              {questions.map((question, index) => (
                // It goes to the field and not out, so it can be changed before it is sent.
                <Pressable
                  key={question}
                  accessibilityRole="button"
                  accessibilityHint={strings.coach.questionHint}
                  accessibilityState={{ disabled: dictation.listening }}
                  disabled={dictation.listening}
                  onPress={() => {
                    haptics.select();
                    setText(question);
                  }}
                  className="px-4 active:opacity-70"
                >
                  <View
                    className={`min-h-14 justify-center py-[11px] ${
                      index > 0 ? 'border-t border-border' : ''
                    }`}
                  >
                    <Body>{question}</Body>
                  </View>
                </Pressable>
              ))}
            </View>
          ) : null}
        </ScrollView>
      ) : (
        <Conversation
          key={threadId}
          title={thread?.title}
          history={history.query}
          messages={messages}
          shown={shown}
          thinking={Boolean(waiting && !waiting.answer)}
          reading={reading}
        />
      )}

      <ThreadsSheet ref={list} />
    </Screen>
  );
}
