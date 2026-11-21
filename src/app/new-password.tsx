import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { FormError } from '@/components/ui/form-error';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { newPasswordSchema, type NewPasswordValues } from '@/features/auth/credentials';
import { authErrorMessage } from '@/features/auth/errors';
import { PasswordRules } from '@/features/auth/password-rules';
import { supabase } from '@/lib/supabase';
import { strings } from '@/strings';

export default function NewPasswordScreen() {
  const router = useRouter();
  const [failure, setFailure] = useState<string | null>(null);

  const form = useForm<NewPasswordValues>({
    resolver: zodResolver(newPasswordSchema),
    defaultValues: { password: '' },
  });

  const password = useWatch({ control: form.control, name: 'password' });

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
        render={({ field }) => (
          <TextField
            label={strings.auth.newPassword}
            icon="lock-outline"
            revealable
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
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

      <PasswordRules value={password ?? ''} />

      <FormError message={failure} />
    </Screen>
  );
}
