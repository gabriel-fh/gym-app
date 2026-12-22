import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useQueryClient } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { Body, Caption } from '@/components/ui/typography';
import { useSession } from '@/features/auth/session-provider';
import { MAX_QUESTION, askCoach } from '@/features/coach/ask';
import {
  confirmThread,
  isNewThread,
  startNewThread,
  useCurrentThread,
} from '@/features/coach/current-thread';
import { questionsOf } from '@/features/coach/questions';
import { Thinking } from '@/features/coach/thinking';
import { ThreadsSheet } from '@/features/coach/threads-sheet';
import { unstored, type Sent } from '@/features/coach/sent';
import { useCoach, useCoachThreads } from '@/features/coach/use-coach';
import { useDictation } from '@/features/coach/use-dictation';
import { useReading } from '@/features/coach/use-reading';
import { useProgress } from '@/features/progress/use-progress';
import { haptics } from '@/lib/haptics';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { fontFamily, typeScale } from '@/theme/tokens';

type TurnProps = {
  role: 'user' | 'assistant';
  content: string;
  /** Absent while the answer is still arriving: there is nothing finished to read. */
  onRead?: () => void;
  reading?: boolean;
};

/** One turn. Mine is a filled block; the coach's is the page itself, so it reads long. */
function Turn({ role, content, onRead, reading = false }: TurnProps) {
  const colors = useThemeColors();

  if (role === 'assistant') {
    return (
      <View className="gap-1 py-1">
        <Body>{content}</Body>

        {onRead ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={reading ? strings.coach.stopSpeaking : strings.coach.speak}
            onPress={onRead}
            hitSlop={10}
            className="h-8 w-8 items-center justify-center rounded-full active:opacity-60"
          >
            <MaterialCommunityIcons
              name={reading ? 'stop-circle-outline' : 'volume-high'}
              size={18}
              color={reading ? colors.accentFill : colors.textMuted}
            />
          </Pressable>
        ) : null}
      </View>
    );
  }

  return (
    <View className="self-end rounded-lg bg-surface px-4 py-3" style={{ maxWidth: '85%' }}>
      <Body>{content}</Body>
    </View>
  );
}

export default function CoachScreen() {
  const { session } = useSession();
  const colors = useThemeColors();
  const client = useQueryClient();
  const userId = session?.user.id;
  const threadId = useCurrentThread();
  const history = useCoach(userId, threadId);
  const { threads } = useCoachThreads(userId);
  const thread = threads.find((entry) => entry.id === threadId) ?? null;
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const list = useRef<BottomSheetModal>(null);
  // Set while older messages are added above, so the view stays where it was instead of
  // jumping to the end.
  const readingBack = useRef(false);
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

    const entry: Sent = { question, sendId, threadId: asked, userId, answer: '' };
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
      {failed ? <Caption className="text-danger">{failed}</Caption> : null}
      {dictation.listening ? <Caption>{strings.coach.dictating}</Caption> : null}
      {dictation.error ? <Caption className="text-danger">{dictation.error}</Caption> : null}

      <View className="flex-row items-end gap-2 rounded-lg bg-surface p-1.5">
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
            paddingHorizontal: 12,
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
              className="absolute h-11 w-11 rounded-full bg-accent-fill"
              style={ring}
            />

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={strings.coach.stopDictating}
              onPress={dictation.stop}
              className="h-11 w-11 items-center justify-center rounded-full bg-accent-fill active:opacity-85"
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
                onPress={() => void dictation.start(text)}
                disabled={asking}
                className="h-11 w-11 items-center justify-center rounded-full active:opacity-60"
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
              className="h-11 w-11 items-center justify-center rounded-full bg-accent-fill active:opacity-85"
              style={{ opacity: asking || empty ? 0.4 : 1 }}
            >
              <MaterialCommunityIcons name="arrow-up" size={22} color={colors.onAccent} />
            </Pressable>
          </>
        )}
      </View>
    </View>
  );

  const blank = messages.length === 0 && shown.length === 0;
  // Only a new conversation needs the numbers the ready questions come from.
  const progress = useProgress(blank ? userId : undefined).data;
  const questions = progress?.phase ? questionsOf(progress) : [];

  const actions = (
    <View className="flex-row items-center gap-1">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={strings.coach.threads}
        accessibilityState={{ disabled: asking }}
        onPress={() => list.current?.present()}
        disabled={asking}
        className="h-11 w-11 items-center justify-center rounded-full active:opacity-60"
        style={{ opacity: asking ? 0.4 : 1 }}
      >
        <MaterialCommunityIcons name="history" size={24} color={colors.text} />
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
        style={{ opacity: asking || blank ? 0.4 : 1 }}
      >
        <MaterialCommunityIcons name="square-edit-outline" size={22} color={colors.text} />
      </Pressable>
    </View>
  );

  return (
    <Screen
      title={strings.tabs.coach}
      subtitle={thread?.title}
      headerRight={actions}
      scroll={false}
      fill
      footer={field}
    >
      {blank ? (
        <ScrollView
          className="flex-1"
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ gap: 24, paddingBottom: 16 }}
        >
          <EmptyState title={strings.coach.empty} body={strings.coach.emptyHint} items={[]} />

          {questions.length > 0 ? (
            <View className="gap-2">
              {questions.map((question) => (
                // It goes to the field and not out, so it can be changed before it is sent.
                <Pressable
                  key={question}
                  accessibilityRole="button"
                  accessibilityHint={strings.coach.questionHint}
                  disabled={dictation.listening}
                  onPress={() => {
                    haptics.select();
                    setText(question);
                  }}
                  className="min-h-12 justify-center rounded-md bg-surface px-4 py-3 active:opacity-70"
                >
                  <Body>{question}</Body>
                </Pressable>
              ))}
            </View>
          ) : null}
        </ScrollView>
      ) : (
        <ScrollView
          ref={scroller}
          className="flex-1"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ gap: 16, paddingBottom: 16 }}
          onContentSizeChange={() => {
            if (readingBack.current) {
              readingBack.current = false;
              return;
            }
            scroller.current?.scrollToEnd({ animated: true });
          }}
        >
          {history.query.hasNextPage ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                readingBack.current = true;
                void history.query.fetchNextPage();
              }}
              disabled={history.query.isFetchingNextPage}
              className="min-h-11 items-center justify-center active:opacity-60"
            >
              <Caption>{strings.coach.older}</Caption>
            </Pressable>
          ) : null}

          {messages.map((message) => (
            <Turn
              key={message.id}
              role={message.role}
              content={message.content}
              onRead={
                message.role === 'assistant'
                  ? () => reading.toggle(message.id, message.content)
                  : undefined
              }
              reading={reading.speaking === message.id}
            />
          ))}

          {/* Until the stored turns arrive; once they do, they are the ones shown. */}
          {shown.map(({ entry, left }) => (
            <View key={entry.sendId} className="gap-4">
              {left.question ? <Turn role="user" content={entry.question} /> : null}
              {left.answer && entry.answer ? (
                <Turn role="assistant" content={entry.answer} />
              ) : null}
            </View>
          ))}
          {waiting && !waiting.answer ? <Thinking /> : null}
        </ScrollView>
      )}

      <ThreadsSheet ref={list} />
    </Screen>
  );
}
