import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { View } from 'react-native';

import { BrandLockup } from '@/components/brand/lockup';
import { Button } from '@/components/ui/button';
import { FormError } from '@/components/ui/form-error';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { signInSchema, type SignInValues } from '@/features/auth/credentials';
import { authErrorMessage } from '@/features/auth/errors';
import { supabase } from '@/lib/supabase';
import { strings } from '@/strings';

export default function SignInScreen() {
  const router = useRouter();
  const [failure, setFailure] = useState<string | null>(null);

  const form = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: '', password: '' },
  });

  const submit = form.handleSubmit(async (values) => {
    setFailure(null);

    const { error } = await supabase.auth.signInWithPassword({
      email: values.email.trim(),
      password: values.password,
    });

    if (error) {
      setFailure(authErrorMessage(error));
    }
  });

  return (
    <Screen
      title={strings.auth.signInTitle}
      subtitle={strings.auth.signInSubtitle}
      above={<BrandLockup name={strings.app.name} />}
    >
      <View className="gap-5">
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
              placeholder="voce@email.com"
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
              icon="lock-outline"
              revealable
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={fieldState.error?.message}
              autoCapitalize="none"
              autoComplete="current-password"
              textContentType="password"
              secureTextEntry
              onSubmitEditing={() => void submit()}
              returnKeyType="go"
            />
          )}
        />
      </View>

      <View className="-mt-4 flex-row">
        <Button
          label={strings.auth.forgotPassword}
          variant="ghost"
          size="md"
          fullWidth={false}
          onPress={() => router.push('/forgot-password')}
        />
      </View>

      <FormError message={failure} />

      <View className="gap-2">
        <Button
          label={strings.auth.signIn}
          onPress={submit}
          loading={form.formState.isSubmitting}
          testID="sign-in-submit"
        />
        <Button
          label={strings.auth.noAccount}
          variant="ghost"
          size="md"
          onPress={() => router.push('/sign-up')}
        />
      </View>
    </Screen>
  );
}
