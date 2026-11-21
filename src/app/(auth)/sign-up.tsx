import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Text } from 'react-native';

import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { signUpSchema, type SignUpValues } from '@/features/auth/credentials';
import { authErrorMessage } from '@/features/auth/errors';
import { confirmRedirectUrl } from '@/features/auth/exchange';
import { supabase } from '@/lib/supabase';
import { strings } from '@/strings';

export default function SignUpScreen() {
  const router = useRouter();
  const [failure, setFailure] = useState<string | null>(null);

  const form = useForm<SignUpValues>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { email: '', password: '' },
  });

  const submit = form.handleSubmit(async (values) => {
    setFailure(null);

    const { error } = await supabase.auth.signUp({
      email: values.email.trim(),
      password: values.password,
      options: { emailRedirectTo: confirmRedirectUrl },
    });

    if (error) {
      setFailure(authErrorMessage(error));
      return;
    }

    router.replace('/check-email');
  });

  return (
    <Screen
      title={strings.auth.signUpTitle}
      subtitle={strings.auth.signUpSubtitle}
      footer={
        <>
          <Button
            label={strings.auth.signUp}
            onPress={submit}
            loading={form.formState.isSubmitting}
            testID="sign-up-submit"
          />
          <Button label={strings.auth.hasAccount} variant="ghost" onPress={() => router.back()} />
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
            textContentType="emailAddress"
            inputMode="email"
          />
        )}
      />

      <Controller
        control={form.control}
        name="password"
        render={({ field, fieldState }) => (
          <TextField
            label={strings.auth.password}
            hint={strings.auth.passwordHint}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            secureTextEntry
            onSubmitEditing={() => void submit()}
            returnKeyType="go"
          />
        )}
      />

      {failure ? (
        <Text accessibilityLiveRegion="polite" className="font-medium text-base text-danger">
          {failure}
        </Text>
      ) : null}
    </Screen>
  );
}
