import { Text, View } from 'react-native';

type Props = {
  code: string;
  size?: number;
  /** On an ink field the badge is ember; on the page ground it is ink. */
  onInk?: boolean;
};

/**
 * The letter of the workout, in a filled block. It is the workout's identity across
 * the app: the day's card, the week, the calendar, the session header.
 *
 * The fill always sits on a field, never on a grey tile, because ember beside grey
 * goes muddy.
 */
export function WorkoutBadge({ code, size = 44, onInk = false }: Props) {
  return (
    <View
      style={{ width: size, height: size }}
      className={`items-center justify-center rounded-sm ${onInk ? 'bg-accent' : 'bg-ink'}`}
    >
      <Text
        style={{ fontSize: Math.round(size * 0.42), letterSpacing: -0.6 }}
        className={`font-bold ${onInk ? 'text-on-accent' : 'text-on-ink'}`}
      >
        {code}
      </Text>
    </View>
  );
}
