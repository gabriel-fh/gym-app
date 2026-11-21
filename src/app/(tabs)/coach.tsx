import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';

import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { Body, Caption } from '@/components/ui/typography';
import { useSession } from '@/features/auth/session-provider';
import { askCoach } from '@/features/coach/ask';
import { useCoach } from '@/features/coach/use-coach';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';
import { radius, typeScale } from '@/theme/tokens';

/** One turn. Mine is a filled block; the coach's is the page itself, so it reads long. */
function Turn({ role, content }: { role: 'user' | 'assistant'; content: string }) {
  if (role === 'assistant') {
    return (
      <View className="gap-1 py-1">
        <Body>{content}</Body>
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

  const messages = history.data ?? [];

  const send = async () => {
    const question = text.trim();

    if (!question || asking) {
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
    } finally {
      setAsking(false);
      setAnswer('');
      await client.invalidateQueries({ queryKey: ['coach'] });
    }
  };

  const field = (
    <View className="flex-row items-end gap-2">
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={strings.coach.placeholder}
        placeholderTextColor={colors.textMuted}
        accessibilityLabel={strings.coach.placeholder}
        multiline
        style={{
          flex: 1,
          minHeight: 48,
          maxHeight: 120,
          paddingHorizontal: 14,
          paddingVertical: 12,
          borderRadius: radius.md,
          backgroundColor: colors.surfaceMuted,
          color: colors.text,
          fontSize: typeScale.body.size,
        }}
      />

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={strings.coach.send}
        accessibilityState={{ disabled: asking || text.trim().length === 0 }}
        onPress={send}
        disabled={asking || text.trim().length === 0}
        className="h-12 w-12 items-center justify-center rounded-md bg-accent-fill active:opacity-85"
        style={{ opacity: asking || text.trim().length === 0 ? 0.4 : 1 }}
      >
        <MaterialCommunityIcons name="arrow-up" size={22} color={colors.onAccent} />
      </Pressable>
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
            <Turn key={message.id} role={message.role} content={message.content} />
          ))}

          {answer ? <Turn role="assistant" content={answer} /> : null}
          {asking && !answer ? <Caption>{strings.coach.thinking}</Caption> : null}
          {failure ? <Caption className="text-danger">{failure}</Caption> : null}
        </ScrollView>
      )}
    </Screen>
  );
}
