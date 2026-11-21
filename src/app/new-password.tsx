import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Text } from 'react-native';

import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { newPasswordSchema, type NewPasswordValues } from '@/features/auth/credentials';
import { authErrorMessage } from '@/features/auth/errors';
import { supabase } from '@/lib/supabase';
import { strings } from '@/strings';

export default function NewPasswordScreen() {
  const router = useRouter();
  const [failure, setFailure] = useState<string | null>(null);

  const form = useForm<NewPasswordValues>({
    resolver: zodResolver(newPasswordSchema),
    defaultValues: { password: '' },
  });

  const submit = form.handleSubmit(async (values) => {
    setFailure(null);

    const { error } = await supabase.auth.updateUser({ password: values.password });

    if (error) {
      setFailure(authErrorMessage(error));
      return;
    }

    router.replace('/');
  });

  return (
    <Screen
      title={strings.auth.newPasswordTitle}
      subtitle={strings.auth.passwordHint}
      footer={
        <Button
          label={strings.auth.savePassword}
          onPress={submit}
          loading={form.formState.isSubmitting}
        />
      }
    >
      <Controller
        control={form.control}
        name="password"
        render={({ field, fieldState }) => (
          <TextField
            label={strings.auth.newPassword}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            secureTextEntry
            autoFocus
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
