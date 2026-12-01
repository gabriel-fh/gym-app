import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useQueryClient } from '@tanstack/react-query';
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
import { useCoach } from '@/features/coach/use-coach';
import { useDictation } from '@/features/coach/use-dictation';
import { useReading } from '@/features/coach/use-reading';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { typeScale } from '@/theme/tokens';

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
  const history = useCoach(session?.user.id);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);

  const [text, setText] = useState('');
  const [answer, setAnswer] = useState('');
  const [asking, setAsking] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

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

  const messages = history.data ?? [];
  const empty = text.trim().length === 0;

  const send = async () => {
    const question = text.trim();

    if (!question || asking) {
      return;
    }

    // Said here, with the question still in the field to cut, not after it is gone.
    if (question.length > MAX_QUESTION) {
      setFailure(strings.coach.tooLong);
      return;
    }

    setText('');
    setFailure(null);
    setAnswer('');
    setAsking(true);

    try {
      await askCoach(question, (chunk) => setAnswer((current) => current + chunk));
    } catch (error) {
      setFailure(error instanceof Error ? error.message : strings.coach.failed);
      // A question that got no answer comes back to the field, unless something new was
      // typed meanwhile.
      setText((current) => (current.trim() ? current : question));
    } finally {
      setAsking(false);
      setAnswer('');
      await client.invalidateQueries({ queryKey: ['coach'] });
    }
  };

  const field = (
    <View className="gap-1.5">
      {dictation.listening ? <Caption>{strings.coach.dictating}</Caption> : null}
      {dictation.error ? <Caption className="text-danger">{dictation.error}</Caption> : null}

      <View className="flex-row items-end gap-2 rounded-xl bg-surface p-1.5">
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

  return (
    <Screen title={strings.tabs.coach} scroll={false} fill footer={field}>
      {messages.length === 0 && !asking ? (
        <EmptyState title={strings.coach.empty} body={strings.coach.emptyHint} items={[]} />
      ) : (
        <ScrollView
          ref={scroller}
          className="flex-1"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ gap: 16, paddingBottom: 16 }}
          onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: true })}
        >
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

          {answer ? <Turn role="assistant" content={answer} /> : null}
          {asking && !answer ? <Caption>{strings.coach.thinking}</Caption> : null}
          {failure ? <Caption className="text-danger">{failure}</Caption> : null}
        </ScrollView>
      )}
    </Screen>
  );
}
