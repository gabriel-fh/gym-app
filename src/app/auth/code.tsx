import { zodResolver } from '@hookform/resolvers/zod';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { View } from 'react-native';

import { Back } from '@/components/ui/back';
import { Button } from '@/components/ui/button';
import { FormError } from '@/components/ui/form-error';
import { Screen } from '@/components/ui/screen';
import { TextAction } from '@/components/ui/text-action';
import { TextField } from '@/components/ui/text-field';
import { Caption } from '@/components/ui/typography';
import { recoveryCodeSchema, type RecoveryCodeValues } from '@/features/auth/credentials';
import { codeDigits, sendRecoveryCode, verifyRecoveryCode } from '@/features/auth/recovery';
import { strings } from '@/strings';

/**
 * Where the code of the email is typed. It sits outside the signed-out group because the
 * code signs in, and the guard would send that session home before the new password is set.
 */
export default function RecoveryCodeScreen() {
  const { email } = useLocalSearchParams<{ email?: string }>();
  const router = useRouter();
  const [failure, setFailure] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [resent, setResent] = useState(false);

  const form = useForm<RecoveryCodeValues>({
    resolver: zodResolver(recoveryCodeSchema),
    defaultValues: { code: '' },
  });

  if (!email) {
    return <Redirect href="/forgot-password" />;
  }

  const submit = form.handleSubmit(async ({ code }) => {
    setFailure(null);
    setResent(false);
    const message = await verifyRecoveryCode(email, code);

    if (message) {
      setFailure(message);
      return;
    }

    router.replace('/new-password');
  });

  const resend = async () => {
    setFailure(null);
    setResent(false);
    setSending(true);
    const message = await sendRecoveryCode(email);
    setSending(false);
    setFailure(message);

    if (!message) {
      form.reset();
      setResent(true);
    }
  };

  return (
    <Screen
      title={strings.auth.codeTitle}
      subtitle={strings.auth.codeSubtitle.replace('%s', email)}
      above={<Back />}
    >
      <Controller
        control={form.control}
        name="code"
        render={({ field, fieldState }) => (
          <TextField
            label={strings.auth.code}
            icon="email-outline"
            value={field.value}
            onChangeText={(text) => field.onChange(codeDigits(text))}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
            keyboardType="number-pad"
            inputMode="numeric"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            autoFocus
            onSubmitEditing={() => void submit()}
            returnKeyType="go"
          />
        )}
      />

      <FormError message={failure} />

      {resent ? (
        <Caption accessibilityLiveRegion="polite">{strings.auth.codeResent}</Caption>
      ) : null}

      <View className="flex-row items-center justify-between gap-4">
        <TextAction
          label={strings.auth.codeResend}
          disabled={sending || form.formState.isSubmitting}
          onPress={() => void resend()}
        />
        <Button
          label={strings.common.continue}
          fullWidth={false}
          onPress={submit}
          disabled={sending}
          loading={form.formState.isSubmitting}
        />
      </View>
    </Screen>
  );
}
