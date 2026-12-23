import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { View } from 'react-native';

import { BrandLockup } from '@/components/brand/lockup';
import { Button } from '@/components/ui/button';
import { FormError } from '@/components/ui/form-error';
import { Screen } from '@/components/ui/screen';
import { TextAction } from '@/components/ui/text-action';
import { TextField } from '@/components/ui/text-field';
import { signUpSchema, type SignUpValues } from '@/features/auth/credentials';
import { authErrorMessage } from '@/features/auth/errors';
import { confirmRedirectUrl } from '@/features/auth/exchange';
import { PasswordRules } from '@/features/auth/password-rules';
import { supabase } from '@/lib/supabase';
import { strings } from '@/strings';

export default function SignUpScreen() {
  const router = useRouter();
  const [failure, setFailure] = useState<string | null>(null);

  const form = useForm<SignUpValues>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { email: '', password: '' },
    mode: 'onTouched',
  });

  const password = useWatch({ control: form.control, name: 'password' });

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
      above={<BrandLockup name={strings.app.name} />}
    >
      <View className="gap-[18px]">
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
              placeholder={strings.auth.emailPlaceholder}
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
          render={({ field }) => (
            <TextField
              label={strings.auth.password}
              icon="lock-outline"
              revealable
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              autoCapitalize="none"
              autoComplete="new-password"
              textContentType="newPassword"
              secureTextEntry
              onSubmitEditing={() => void submit()}
              returnKeyType="go"
            />
          )}
        />
      </View>

      <PasswordRules value={password ?? ''} />

      <FormError message={failure} />

      <View className="flex-row items-center justify-between gap-4">
        <TextAction label={strings.auth.hasAccount} onPress={() => router.back()} />
        <Button
          label={strings.auth.signUp}
          fullWidth={false}
          onPress={submit}
          loading={form.formState.isSubmitting}
          testID="sign-up-submit"
        />
      </View>
    </Screen>
  );
}
