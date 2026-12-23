import { View } from 'react-native';

import { Body } from '@/components/ui/typography';

import { blocksOf, type Span } from './answer-model';

function Words({ spans }: { spans: readonly Span[] }) {
  return spans.map((span, index) =>
    span.strong ? (
      <Body key={index} className="font-semibold">
        {span.text}
      </Body>
    ) : (
      span.text
    ),
  );
}

/** The coach's words, with the names in bold and one movement a line. */
export function Answer({ text }: { text: string }) {
  return blocksOf(text).map((block, index, all) => {
    const listed = block.kind === 'item' && all[index - 1]?.kind === 'item';
    const space = index === 0 ? '' : listed ? 'mt-2' : 'mt-3';

    if (block.kind === 'text') {
      return (
        <Body key={index} className={space}>
          <Words spans={block.spans} />
        </Body>
      );
    }

    return (
      <View key={index} className={`flex-row ${space}`}>
        {block.marker ? (
          <Body className="min-w-6 text-text-muted">{block.marker}</Body>
        ) : (
          <View className="h-[22px] w-4 justify-center">
            <View className="h-[5px] w-[5px] rounded-full bg-text-muted" />
          </View>
        )}
        <Body className="flex-1">
          <Words spans={block.spans} />
        </Body>
      </View>
    );
  });
}
