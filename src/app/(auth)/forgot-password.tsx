import { zodResolver } from '@hookform/resolvers/zod';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { FormError } from '@/components/ui/form-error';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { forgotPasswordSchema, type ForgotPasswordValues } from '@/features/auth/credentials';
import { authErrorMessage } from '@/features/auth/errors';
import { recoveryRedirectUrl } from '@/features/auth/exchange';
import { supabase } from '@/lib/supabase';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const colors = useThemeColors();
  const [failure, setFailure] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const form = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const submit = form.handleSubmit(async (values) => {
    setFailure(null);

    const { error } = await supabase.auth.resetPasswordForEmail(values.email.trim(), {
      redirectTo: recoveryRedirectUrl,
    });

    if (error) {
      setFailure(authErrorMessage(error));
      return;
    }

    setSent(true);
  });

  return (
    <Screen
      title={strings.auth.forgotTitle}
      subtitle={strings.auth.forgotSubtitle}
      footer={
        <>
          <Button
            label={strings.auth.sendResetLink}
            onPress={submit}
            loading={form.formState.isSubmitting}
            disabled={sent}
          />
          <Button
            label={strings.common.back}
            variant="ghost"
            size="md"
            onPress={() => router.back()}
          />
        </>
      }
    >
      <Controller
        control={form.control}
        name="email"
        render={({ field, fieldState }) => (
          <TextField
            label={strings.auth.email}
            icon="email-outline"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            inputMode="email"
            onSubmitEditing={() => void submit()}
            returnKeyType="go"
          />
        )}
      />

      {sent ? (
        <View
          accessibilityLiveRegion="polite"
          className="flex-row items-center gap-3 rounded-sm bg-surface-muted p-4"
        >
          <MaterialCommunityIcons name="check" size={20} color={colors.success} />
          <Text className="flex-1 font-medium text-[15px] text-text">
            {strings.auth.resetSent}
          </Text>
        </View>
      ) : null}

      <FormError message={failure} />
    </Screen>
  );
}
