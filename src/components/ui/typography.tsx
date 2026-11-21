import { Text, type TextProps } from 'react-native';

import { typeScale } from '@/theme/tokens';

type Props = TextProps & { className?: string };

type Step = keyof typeof typeScale;

function step(name: Step) {
  return {
    fontSize: typeScale[name].size,
    lineHeight: typeScale[name].lineHeight,
    letterSpacing: typeScale[name].tracking,
  };
}

const TABULAR = { fontVariant: ['tabular-nums' as const] };

/**
 * The one count a screen is built around: the rest clock, the week's tally. One per
 * screen, never two, and always a number.
 */
export function Display({ className = '', style, ...rest }: Props) {
  return (
    <Text
      style={[step('display'), TABULAR, style]}
      className={`font-bold text-text ${className}`}
      {...rest}
    />
  );
}

export function ScreenTitle({ className = '', style, ...rest }: Props) {
  return (
    <Text
      accessibilityRole="header"
      style={[step('title'), style]}
      className={`font-bold text-text ${className}`}
      {...rest}
    />
  );
}

/** Names the block it opens. Semibold, not bold: bold at this size shouts. */
export function Headline({ className = '', style, ...rest }: Props) {
  return (
    <Text
      style={[step('headline'), style]}
      className={`font-semibold text-text ${className}`}
      {...rest}
    />
  );
}

/**
 * Names a group or a field. Sentence case at caption size: the small upper-case
 * letter-spaced label is the single clearest tell of a generated interface.
 */
export function Label({ className = '', style, ...rest }: Props) {
  return (
    <Text
      style={[step('caption'), style]}
      className={`font-medium text-text-muted ${className}`}
      {...rest}
    />
  );
}

export function Body({ className = '', style, ...rest }: Props) {
  return (
    <Text style={[step('body'), style]} className={`font-sans text-text ${className}`} {...rest} />
  );
}

export function Muted({ className = '', style, ...rest }: Props) {
  return (
    <Text
      style={[step('body'), style]}
      className={`font-sans text-text-muted ${className}`}
      {...rest}
    />
  );
}

export function Caption({ className = '', style, ...rest }: Props) {
  return (
    <Text
      style={[step('caption'), style]}
      className={`font-sans text-text-muted ${className}`}
      {...rest}
    />
  );
}

/** Any number the eye reads down a column or watches change. */
export function Numeral({ className = '', style, ...rest }: Props) {
  return (
    <Text style={[TABULAR, style]} className={`font-bold text-text ${className}`} {...rest} />
  );
}
