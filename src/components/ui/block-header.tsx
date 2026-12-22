import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Caption, Headline } from './typography';

type Props = {
  title: string;
  hint?: string;
  /** A line that only shows in some states, under the hint. */
  children?: ReactNode;
};

/** Names a block and says what it holds, one step of the scale apart. */
export function BlockHeader({ title, hint, children }: Props) {
  return (
    <View className="gap-0.5">
      <Headline>{title}</Headline>
      {hint ? <Caption>{hint}</Caption> : null}
      {children}
    </View>
  );
}
