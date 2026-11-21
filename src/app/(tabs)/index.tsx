import { useQuery } from '@tanstack/react-query';
import { Text, View } from 'react-native';

import { Screen } from '@/components/ui/screen';
import { useSession } from '@/features/auth/session-provider';
import { localDateToday } from '@/lib/local-date';
import { supabase } from '@/lib/supabase';
import { strings } from '@/strings';

/**
 * Placeholder for the day screen, which etapa 2 builds. It already reads the real
 * phase, so the data path from the device to the database is proven end to end.
 */
export default function TodayScreen() {
  const { session, profile } = useSession();

  const program = useQuery({
    queryKey: ['current-program', session?.user.id],
    enabled: Boolean(session),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('programs')
        .select('id, name, phase_number, weeks, starts_on, ends_on, status')
        .in('status', ['scheduled', 'active'])
        .order('starts_on', { ascending: true })
        .limit(1)
        .maybeSingle();

      if (error) {
        throw error;
      }

      return data;
    },
  });

  const greeting = profile?.display_name ? `Olá, ${profile.display_name}` : strings.tabs.today;

  return (
    <Screen title={greeting} subtitle={localDateToday()}>
      <View className="gap-3 rounded-lg border border-border bg-surface p-5">
        {program.isLoading ? (
          <Text className="font-sans text-lg text-text-muted">{strings.common.loading}</Text>
        ) : program.data ? (
          <>
            <Text className="font-bold text-2xl text-text">{program.data.name}</Text>
            <Text className="font-sans text-lg text-text-muted">
              {`${program.data.weeks} semanas, de ${program.data.starts_on} a ${program.data.ends_on}`}
            </Text>
          </>
        ) : (
          <Text className="font-sans text-lg text-text-muted">
            Nenhuma fase ainda. O treino do dia chega na etapa 2.
          </Text>
        )}
      </View>
    </Screen>
  );
}
