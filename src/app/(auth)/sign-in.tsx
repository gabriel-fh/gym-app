import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { View } from 'react-native';

import { BrandLockup } from '@/components/brand/lockup';
import { Button } from '@/components/ui/button';
import { FormError } from '@/components/ui/form-error';
import { Screen } from '@/components/ui/screen';
import { TextAction } from '@/components/ui/text-action';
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
    <Screen title={strings.auth.signInTitle} above={<BrandLockup name={strings.app.name} />}>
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

      <FormError message={failure} />

      <View className="gap-3">
        <View className="flex-row items-center justify-between gap-4">
          <TextAction
            label={strings.auth.forgotPassword}
            onPress={() => router.push('/forgot-password')}
          />
          <Button
            label={strings.auth.signIn}
            fullWidth={false}
            onPress={submit}
            loading={form.formState.isSubmitting}
            testID="sign-in-submit"
          />
        </View>
        <View className="flex-row">
          <TextAction label={strings.auth.noAccount} onPress={() => router.push('/sign-up')} />
        </View>
      </View>
    </Screen>
  );
}
