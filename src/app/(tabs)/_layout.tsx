import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Tabs } from 'expo-router';
import { View } from 'react-native';

import { SyncBar } from '@/components/ui/sync-bar';
import { UpdateBar } from '@/components/ui/update-bar';
import { TabBar } from '@/components/ui/tab-bar';
import { SessionBar } from '@/features/session/session-bar';
import { ErrorScreen } from '@/components/ui/error-screen';
import { recordError } from '@/lib/error-reporting';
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

export default function TabsLayout() {
  return (
    <View className="flex-1 bg-background">
      <SessionBar />
      <UpdateBar />
      <SyncBar />

      <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false }}>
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
    </View>
  );
}
