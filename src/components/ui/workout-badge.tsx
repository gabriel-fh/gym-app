import { Text, View } from 'react-native';

type Props = {
  code: string;
  size?: number;
  /** The day's workout. Its letter block is the one ember thing on the screen. */
  today?: boolean;
  /** On the page instead of in a card, where the quiet block needs a tone of its own. */
  onPage?: boolean;
};

/**
 * The letter of the workout, in a filled block. It is the workout's identity across
 * the app: the day's card, the week, the calendar, the session header.
 *
 * The day's block is painted in the closed-down ember, not the open one, because a
 * letter has to sit on it and near-white on open ember is 2.9:1. Every other day is
 * the page's own colour, the same fill a disabled action takes, so the two read as
 * one material in both themes.
 */
export function WorkoutBadge({ code, size = 44, today = false, onPage = false }: Props) {
  return (
    <View
      style={{ width: size, height: size }}
      className={`items-center justify-center rounded-sm ${
        today ? 'bg-accent-fill' : onPage ? 'bg-surface' : 'bg-background'
      }`}
    >
      <Text
        style={{ fontSize: Math.round(size * 0.42), letterSpacing: -0.6 }}
        className={`font-bold ${today ? 'text-on-accent' : 'text-text'}`}
      >
        {code}
      </Text>
    </View>
  );
}
