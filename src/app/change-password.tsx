import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';

import { Back } from '@/components/ui/back';
import { Button } from '@/components/ui/button';
import { FormError } from '@/components/ui/form-error';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { changePassword } from '@/features/auth/change-password';
import { changePasswordSchema, type ChangePasswordValues } from '@/features/auth/credentials';
import { PasswordRules } from '@/features/auth/password-rules';
import { useSession } from '@/features/auth/session-provider';
import { strings } from '@/strings';

export default function ChangePasswordScreen() {
  const router = useRouter();
  const { session } = useSession();
  const [failure, setFailure] = useState<string | null>(null);
  const [changed, setChanged] = useState(false);

  const form = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { current: '', password: '' },
  });

  const password = useWatch({ control: form.control, name: 'password' });

  const submit = form.handleSubmit(async (values) => {
    const email = session?.user.email;

    if (!email) {
      return;
    }

    setFailure(null);
    const message = await changePassword(email, values.current, values.password);

    if (message) {
      setFailure(message);
      return;
    }

    form.reset();
    setChanged(true);
  });

  // The keyboard can send too, and a second send would race the check of the old password.
  const send = () => {
    if (!form.formState.isSubmitting) {
      void submit();
    }
  };

  if (changed) {
    return (
      <Screen
        title={strings.auth.passwordChanged}
        subtitle={strings.auth.passwordChangedElsewhere}
        footer={<Button label={strings.common.back} onPress={() => router.back()} />}
      >
        {null}
      </Screen>
    );
  }

  return (
    <Screen
      title={strings.auth.changePassword}
      above={<Back />}
      footer={
        <Button
          label={strings.auth.savePassword}
          onPress={send}
          loading={form.formState.isSubmitting}
        />
      }
    >
      <Controller
        control={form.control}
        name="current"
        render={({ field, fieldState }) => (
          <TextField
            label={strings.auth.currentPassword}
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
          />
        )}
      />

      <Controller
        control={form.control}
        name="password"
        render={({ field, fieldState }) => (
          <TextField
            label={strings.auth.newPassword}
            icon="lock-outline"
            revealable
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            // The rules under the field already say what is missing from a weak one.
            error={fieldState.error?.type === 'custom' ? fieldState.error.message : undefined}
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            secureTextEntry
            onSubmitEditing={send}
            returnKeyType="go"
          />
        )}
      />

      <PasswordRules value={password ?? ''} />

      <FormError message={failure} />
    </Screen>
  );
}
