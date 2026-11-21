import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { BlurView } from 'expo-blur';
import { Tabs } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ErrorScreen } from '@/components/ui/error-screen';
import { recordError } from '@/lib/error-reporting';
import { useScheme, useThemeColors } from '@/theme';
import { fontFamily, tabBarHeight, typeScale } from '@/theme/tokens';
import { strings } from '@/strings';

export function ErrorBoundary({ error, retry }: { error: Error; retry: () => void }) {
  recordError('tabs', error);
  return <ErrorScreen error={error} retry={retry} origin="tabs" />;
}

// One icon family across the whole app.
type IconName = keyof typeof MaterialCommunityIcons.glyphMap;

const TABS: { name: string; title: string; icon: IconName }[] = [
  { name: 'index', title: strings.tabs.today, icon: 'dumbbell' },
  { name: 'calendar', title: strings.tabs.calendar, icon: 'calendar-month-outline' },
  { name: 'progress', title: strings.tabs.progress, icon: 'chart-line' },
  { name: 'coach', title: strings.tabs.coach, icon: 'message-text-outline' },
  { name: 'profile', title: strings.tabs.profile, icon: 'account-outline' },
];

/**
 * The bar is frosted and the page runs under it, the way the gym apps do it. The
 * default Android path barely blurs, so `dimezisBlurView` does the real thing, and a
 * wash sits over it. The wash is the card tone, not the ground: on the ground's grey
 * the ember of the selected tab went muddy, and a bar that is lighter than the page
 * is what separates it from the page.
 */
function TabBarBackground() {
  const colors = useThemeColors();
  const scheme = useScheme();

  return (
    <View style={StyleSheet.absoluteFill}>
      <BlurView
        intensity={80}
        tint={scheme === 'dark' ? 'dark' : 'light'}
        experimentalBlurMethod="dimezisBlurView"
        style={StyleSheet.absoluteFill}
      />
      <View
        style={[StyleSheet.absoluteFill, { backgroundColor: colors.surface, opacity: 0.92 }]}
      />
    </View>
  );
}

export default function TabsLayout() {
  const colors = useThemeColors();
  // The bar floats over the gesture area, so nothing adds the system inset for it and
  // the labels were being cut off at the bottom edge.
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        // The tab you are on is the one thing on the bar that carries the accent.
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarBackground: () => <TabBarBackground />,
        tabBarStyle: {
          position: 'absolute',
          backgroundColor: 'transparent',
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: colors.border,
          height: tabBarHeight + insets.bottom,
          paddingTop: 10,
          paddingBottom: insets.bottom + 10,
          elevation: 0,
        },
        tabBarLabelStyle: { fontFamily: fontFamily.medium, fontSize: typeScale.caption.size },
      }}
    >
      {TABS.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            tabBarIcon: ({ color, size }) => (
              <MaterialCommunityIcons name={tab.icon} color={color as string} size={size} />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
