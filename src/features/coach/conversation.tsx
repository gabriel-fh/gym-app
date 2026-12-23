import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Fragment, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, View, type LayoutChangeEvent } from 'react-native';

import { Body, Caption, Muted } from '@/components/ui/typography';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

import { Answer } from './answer';
import { plainOf, spokenOf } from './answer-model';
import { CopyAnswer } from './copy-answer';
import { lastOrigin, noticeOf } from './origin';
import type { Sent } from './sent';
import { Thinking } from './thinking';
import type { CoachMessage, useCoach } from './use-coach';
import type { Reading } from './use-reading';

type TurnProps = {
  role: 'user' | 'assistant';
  content: string;
  /** The first turn on the page has nothing above it to stand apart from. */
  first: boolean;
  /** Absent while the answer is still arriving: there is nothing finished to read. */
  onRead?: () => void;
  reading?: boolean;
  onLayout?: (event: LayoutChangeEvent) => void;
};

/**
 * One turn. Mine is a filled block; the coach's is the page itself, so it reads long. An
 * answer stays close to its question, and the next question stands further off.
 */
function Turn({ role, content, first, onRead, reading = false, onLayout }: TurnProps) {
  const colors = useThemeColors();

  if (role === 'assistant') {
    return (
      <View className={first ? '' : 'mt-3.5'} onLayout={onLayout}>
        <Answer text={content} />

        {onRead ? (
          <View className="-mb-2 mt-1 flex-row flex-wrap items-center gap-x-6">
            <Pressable
              accessibilityRole="button"
              onPress={onRead}
              className="min-h-11 flex-row items-center gap-2 active:opacity-60"
            >
              <MaterialCommunityIcons
                name={reading ? 'stop-circle-outline' : 'volume-high'}
                size={18}
                color={reading ? colors.text : colors.textMuted}
              />
              <Caption className={`font-medium ${reading ? 'text-text' : 'text-text-muted'}`}>
                {reading ? strings.coach.stopSpeaking : strings.coach.speak}
              </Caption>
            </Pressable>
            <CopyAnswer text={plainOf(content)} />
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <View
      className={`self-end rounded-lg bg-surface px-4 py-[11px] ${first ? '' : 'mt-[22px]'}`}
      style={{ maxWidth: '85%' }}
      onLayout={onLayout}
    >
      <Body>{content}</Body>
    </View>
  );
}

/** Who took over the conversation, said once where it changed. */
function Notice({ text }: { text: string | null }) {
  return text ? (
    <Caption accessibilityLiveRegion="polite" className="mt-3.5">
      {text}
    </Caption>
  ) : null;
}

type Props = {
  title: string | undefined;
  history: ReturnType<typeof useCoach>['query'];
  messages: CoachMessage[];
  /** Turns sent from here that are not stored yet. */
  shown: { entry: Sent; left: { question: boolean; answer: boolean } }[];
  thinking: boolean;
  reading: Reading;
};

/** What was said so far. Mounted once per conversation, so each one opens on its own end. */
export function Conversation({ title, history, messages, shown, thinking, reading }: Props) {
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  // Set while older messages are added above, so the view stays where it was instead of
  // jumping to the end.
  const readingBack = useRef(false);
  const landed = useRef(false);
  const offset = useRef(0);
  const firstEnd = useRef(Number.POSITIVE_INFINITY);
  const [past, setPast] = useState(false);

  const place = () => setPast(offset.current >= firstEnd.current);

  const onFirstLayout = (event: LayoutChangeEvent) => {
    const { y, height } = event.nativeEvent.layout;
    firstEnd.current = y + height;
    place();
  };

  return (
    <View className="flex-1">
      <ScrollView
        ref={scroller}
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 12 }}
        scrollEventThrottle={32}
        onScroll={(event) => {
          offset.current = event.nativeEvent.contentOffset.y;
          place();
        }}
        onContentSizeChange={() => {
          if (readingBack.current) {
            readingBack.current = false;
            return;
          }
          scroller.current?.scrollToEnd({ animated: landed.current });
          landed.current = true;
        }}
      >
        {history.hasNextPage ? (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: history.isFetchingNextPage }}
            onPress={() => {
              readingBack.current = true;
              void history.fetchNextPage();
            }}
            disabled={history.isFetchingNextPage}
            className="min-h-11 items-center justify-center active:opacity-60"
          >
            <Caption className="font-medium">{strings.coach.older}</Caption>
          </Pressable>
        ) : null}

        {messages.map((message, index) => (
          <Fragment key={message.id}>
            <Notice text={noticeOf(lastOrigin(messages.slice(0, index)), message.origin)} />
            <Turn
              role={message.role}
              content={message.content}
              first={index === 0}
              onLayout={index === 0 ? onFirstLayout : undefined}
              onRead={
                message.role === 'assistant'
                  ? () => reading.toggle(message.id, spokenOf(message.content))
                  : undefined
              }
              reading={reading.speaking === message.id}
            />
          </Fragment>
        ))}

        {/* Until the stored turns arrive; once they do, they are the ones shown. */}
        {shown.map(({ entry, left }, index) => {
          const first = messages.length === 0 && index === 0;

          return (
            <View key={entry.sendId}>
              {left.question ? (
                <Turn
                  role="user"
                  content={entry.question}
                  first={first}
                  onLayout={first ? onFirstLayout : undefined}
                />
              ) : null}
              {left.answer && entry.answer ? (
                <>
                  <Notice text={noticeOf(lastOrigin(messages), entry.origin)} />
                  <Turn role="assistant" content={entry.answer} first={first && !left.question} />
                </>
              ) : null}
            </View>
          );
        })}

        {thinking ? (
          <View className="mt-2.5">
            <Thinking />
          </View>
        ) : null}
      </ScrollView>

      {/* The title is the first question, so it only shows once that one is off the page.
          It takes the air under the screen's title, and nothing moves when it comes. */}
      {title && (past || history.hasNextPage) ? (
        <View pointerEvents="none" className="absolute -top-6 left-0 right-0 bg-background pb-2">
          <Muted numberOfLines={1}>{title}</Muted>
        </View>
      ) : null}
    </View>
  );
}
