import { Text, type TextProps } from 'react-native';

type Props = TextProps & { className?: string };

/** The screen's name. Tight tracking, because the face is wide by nature. */
export function ScreenTitle({ className = '', style, ...rest }: Props) {
  return (
    <Text
      accessibilityRole="header"
      style={[{ letterSpacing: -0.8 }, style]}
      className={`font-bold text-[32px] leading-[36px] text-text ${className}`}
      {...rest}
    />
  );
}

/**
 * The ledger's label voice: small, upper case, widely tracked. It names a group,
 * never a value.
 */
export function SectionLabel({ className = '', style, ...rest }: Props) {
  return (
    <Text
      style={[{ letterSpacing: 1.2, textTransform: 'uppercase' }, style]}
      className={`font-medium text-xs text-text-muted ${className}`}
      {...rest}
    />
  );
}

export function Body({ className = '', ...rest }: Props) {
  return <Text className={`font-sans text-base leading-6 text-text ${className}`} {...rest} />;
}

export function Muted({ className = '', ...rest }: Props) {
  return (
    <Text className={`font-sans text-base leading-6 text-text-muted ${className}`} {...rest} />
  );
}

/** Any number the eye reads down a column. */
export function Numeral({ className = '', style, ...rest }: Props) {
  return (
    <Text
      style={[{ fontVariant: ['tabular-nums'] }, style]}
      className={`font-bold text-text ${className}`}
      {...rest}
    />
  );
}
