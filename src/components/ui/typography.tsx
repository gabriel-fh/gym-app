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
 * A palette class passed in by the caller has to beat the component's own, and in
 * NativeWind the winner is decided by the order the rules land in the sheet, not by
 * the order of the string. So the default is dropped when the caller names a colour.
 * Without this an override lost to the component's own class and the line rendered
 * black on black.
 */
const PALETTE =
  /(^|\s)text-(text|text-muted|on-accent|accent|accent-fill|danger|success|background|surface|surface-muted)(\s|$)/;

function tone(fallback: string, className: string): string {
  return PALETTE.test(className) ? className : `${fallback} ${className}`;
}

/**
 * The one count a screen is built around: the rest clock, the week's tally. One per
 * screen, never two, and always a number.
 */
export function Display({ className = '', style, ...rest }: Props) {
  return (
    <Text
      style={[step('display'), TABULAR, style]}
      className={`font-bold ${tone('text-text', className)}`}
      {...rest}
    />
  );
}

export function ScreenTitle({ className = '', style, ...rest }: Props) {
  return (
    <Text
      accessibilityRole="header"
      style={[step('title'), style]}
      className={`font-bold ${tone('text-text', className)}`}
      {...rest}
    />
  );
}

/** Names the block it opens. Semibold, not bold: bold at this size shouts. */
export function Headline({ className = '', style, ...rest }: Props) {
  return (
    <Text
      style={[step('headline'), style]}
      className={`font-semibold ${tone('text-text', className)}`}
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
      className={`font-medium ${tone('text-text-muted', className)}`}
      {...rest}
    />
  );
}

export function Body({ className = '', style, ...rest }: Props) {
  return (
    <Text
      style={[step('body'), style]}
      className={`font-sans ${tone('text-text', className)}`}
      {...rest}
    />
  );
}

export function Muted({ className = '', style, ...rest }: Props) {
  return (
    <Text
      style={[step('body'), style]}
      className={`font-sans ${tone('text-text-muted', className)}`}
      {...rest}
    />
  );
}

export function Caption({ className = '', style, ...rest }: Props) {
  return (
    <Text
      style={[step('caption'), style]}
      className={`font-sans ${tone('text-text-muted', className)}`}
      {...rest}
    />
  );
}

/** Any number the eye reads down a column or watches change. */
export function Numeral({ className = '', style, ...rest }: Props) {
  return (
    <Text
      style={[TABULAR, style]}
      className={`font-bold ${tone('text-text', className)}`}
      {...rest}
    />
  );
}
