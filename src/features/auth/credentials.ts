import { z } from 'zod';

import { strings } from '@/strings';

/**
 * Mirrors what Supabase enforces on the server (10 characters, upper, lower and a
 * digit), so a weak password is caught before a round trip.
 */
export const passwordSchema = z
  .string()
  .min(10, strings.auth.weakPassword)
  .regex(/[a-z]/, strings.auth.weakPassword)
  .regex(/[A-Z]/, strings.auth.weakPassword)
  .regex(/\d/, strings.auth.weakPassword);

export const emailSchema = z
  .string()
  .min(1, strings.auth.requiredField)
  .email(strings.auth.invalidEmail);

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, strings.auth.requiredField),
});

export const signUpSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const newPasswordSchema = z.object({ password: passwordSchema });

/** The current one follows no rule: it may be older than the rules. */
export const changePasswordSchema = z
  .object({ current: z.string().min(1, strings.auth.requiredField), password: passwordSchema })
  .refine((values) => values.password !== values.current, {
    path: ['password'],
    message: strings.auth.samePassword,
  });

export type SignInValues = z.infer<typeof signInSchema>;
export type SignUpValues = z.infer<typeof signUpSchema>;
export type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>;
export type ChangePasswordValues = z.infer<typeof changePasswordSchema>;
export type NewPasswordValues = z.infer<typeof newPasswordSchema>;
