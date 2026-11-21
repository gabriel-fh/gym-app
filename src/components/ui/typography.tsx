import { Text, type TextProps } from 'react-native';

import { typeScale } from '@/theme/tokens';

type Props = TextProps & { className?: string };

/**
 * One very large step, one small step, and as little as possible in between. The
 * display step belongs to one thing per screen, almost always a count.
 */
export function Display({ className = '', style, ...rest }: Props) {
  return (
    <Text
      style={[
        {
          fontSize: typeScale.display.size,
          lineHeight: typeScale.display.lineHeight,
          letterSpacing: typeScale.display.tracking,
          fontVariant: ['tabular-nums'],
        },
        style,
      ]}
      className={`font-bold text-text ${className}`}
      {...rest}
    />
  );
}

export function ScreenTitle({ className = '', style, ...rest }: Props) {
  return (
    <Text
      accessibilityRole="header"
      style={[
        {
          fontSize: typeScale.title.size,
          lineHeight: typeScale.title.lineHeight,
          letterSpacing: typeScale.title.tracking,
        },
        style,
      ]}
      className={`font-bold text-text ${className}`}
      {...rest}
    />
  );
}

export function Headline({ className = '', style, ...rest }: Props) {
  return (
    <Text
      style={[
        {
          fontSize: typeScale.headline.size,
          lineHeight: typeScale.headline.lineHeight,
          letterSpacing: typeScale.headline.tracking,
        },
        style,
      ]}
      className={`font-bold text-text ${className}`}
      {...rest}
    />
  );
}

/**
 * Names a group or a field. Sentence case at a readable size: the small upper-case
 * letter-spaced label is the single clearest tell of a generated interface.
 */
export function Label({ className = '', style, ...rest }: Props) {
  return (
    <Text
      style={[{ fontSize: typeScale.caption.size, lineHeight: typeScale.caption.lineHeight }, style]}
      className={`font-medium text-text-muted ${className}`}
      {...rest}
    />
  );
}

export function Body({ className = '', style, ...rest }: Props) {
  return (
    <Text
      style={[{ fontSize: typeScale.body.size, lineHeight: typeScale.body.lineHeight }, style]}
      className={`font-sans text-text ${className}`}
      {...rest}
    />
  );
}

export function Muted({ className = '', style, ...rest }: Props) {
  return (
    <Text
      style={[{ fontSize: typeScale.body.size, lineHeight: typeScale.body.lineHeight }, style]}
      className={`font-sans text-text-muted ${className}`}
      {...rest}
    />
  );
}

export function Caption({ className = '', style, ...rest }: Props) {
  return (
    <Text
      style={[{ fontSize: typeScale.caption.size, lineHeight: typeScale.caption.lineHeight }, style]}
      className={`font-sans text-text-muted ${className}`}
      {...rest}
    />
  );
}

/** Any number the eye reads down a column or watches change. */
export function Numeral({ className = '', style, ...rest }: Props) {
  return (
    <Text
      style={[{ fontVariant: ['tabular-nums'] }, style]}
      className={`font-bold text-text ${className}`}
      {...rest}
    />
  );
}
