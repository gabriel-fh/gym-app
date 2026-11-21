import { View } from 'react-native';

import { Body, Headline, Muted } from './typography';

type Props = {
  title: string;
  body: string;
  /** What this screen will hold, so the empty state teaches it. */
  items?: readonly string[];
};

/**
 * What the screen will hold, said plainly. No tile with a glyph in it and no row of
 * icon bullets: both are ornament standing where the content will be.
 */
export function EmptyState({ title, body, items }: Props) {
  return (
    <View className="gap-6">
      <View className="gap-2">
        <Headline>{title}</Headline>
        <Muted>{body}</Muted>
      </View>

      {items?.length ? (
        <View className="gap-3 rounded-lg bg-surface p-4">
          {items.map((item) => (
            <Body key={item} className="text-text-muted">
              {item}
            </Body>
          ))}
        </View>
      ) : null}
    </View>
  );
}
