import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Text } from 'react-native';

import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { forgotPasswordSchema, type ForgotPasswordValues } from '@/features/auth/credentials';
import { authErrorMessage } from '@/features/auth/errors';
import { recoveryRedirectUrl } from '@/features/auth/exchange';
import { supabase } from '@/lib/supabase';
import { strings } from '@/strings';

export default function ForgotPasswordScreen() {
  const router = useRouter();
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
          <Button label={strings.common.back} variant="ghost" onPress={() => router.back()} />
        </>
      }
    >
      <Controller
        control={form.control}
        name="email"
        render={({ field, fieldState }) => (
          <TextField
            label={strings.auth.email}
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
        <Text accessibilityLiveRegion="polite" className="font-medium text-base text-success">
          {strings.auth.resetSent}
        </Text>
      ) : null}

      {failure ? (
        <Text accessibilityLiveRegion="polite" className="font-medium text-base text-danger">
          {failure}
        </Text>
      ) : null}
    </Screen>
  );
}
