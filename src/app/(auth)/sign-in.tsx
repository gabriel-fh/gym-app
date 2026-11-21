import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Text, View } from 'react-native';

import { Mark } from '@/components/brand/mark';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { signInSchema, type SignInValues } from '@/features/auth/credentials';
import { authErrorMessage } from '@/features/auth/errors';
import { supabase } from '@/lib/supabase';
import { strings } from '@/strings';
import { useThemeColors } from '@/theme';

export default function SignInScreen() {
  const router = useRouter();
  const colors = useThemeColors();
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
      footer={
        <>
          <Button
            label={strings.auth.signIn}
            onPress={submit}
            loading={form.formState.isSubmitting}
            testID="sign-in-submit"
          />
          <Button
            label={strings.auth.noAccount}
            variant="ghost"
            onPress={() => router.push('/sign-up')}
          />
        </>
      }
    >
      <View className="items-center py-2">
        <Mark size={72} bars={colors.text} stroke={colors.accent} label={strings.app.name} />
      </View>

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

      {failure ? (
        <Text accessibilityLiveRegion="polite" className="font-medium text-base text-danger">
          {failure}
        </Text>
      ) : null}

      <Link href="/forgot-password" className="py-3 font-medium text-base text-text-muted">
        {strings.auth.forgotPassword}
      </Link>
    </Screen>
  );
}
