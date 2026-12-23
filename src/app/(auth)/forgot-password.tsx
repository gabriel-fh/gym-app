import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { FormError } from '@/components/ui/form-error';
import { Screen } from '@/components/ui/screen';
import { TextAction } from '@/components/ui/text-action';
import { TextField } from '@/components/ui/text-field';
import { forgotPasswordSchema, type ForgotPasswordValues } from '@/features/auth/credentials';
import { sendRecoveryCode } from '@/features/auth/recovery';
import { strings } from '@/strings';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const [failure, setFailure] = useState<string | null>(null);

  const form = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const typeCode = (email: string) =>
    router.push({ pathname: '/auth/code', params: { email: email.trim() } });

  const submit = form.handleSubmit(async ({ email }) => {
    setFailure(null);
    const message = await sendRecoveryCode(email);

    if (message) {
      setFailure(message);
      return;
    }

    typeCode(email);
  });

  const skipSending = form.handleSubmit(({ email }) => {
    setFailure(null);
    typeCode(email);
  });

  return (
    <Screen title={strings.auth.forgotTitle} subtitle={strings.auth.forgotSubtitle}>
      <Controller
        control={form.control}
        name="email"
        render={({ field, fieldState }) => (
          <TextField
            label={strings.auth.email}
            icon="email-outline"
            placeholder={strings.auth.emailPlaceholder}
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

      <FormError message={failure} />

      <View className="gap-3">
        <View className="flex-row items-center justify-between gap-4">
          <TextAction label={strings.common.back} onPress={() => router.back()} />
          <Button
            label={strings.auth.sendCode}
            fullWidth={false}
            onPress={submit}
            loading={form.formState.isSubmitting}
          />
        </View>
        <View className="flex-row">
          <TextAction label={strings.auth.haveCode} onPress={() => void skipSending()} />
        </View>
      </View>
    </Screen>
  );
}
