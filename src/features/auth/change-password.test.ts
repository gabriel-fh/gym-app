import { strings } from '@/strings';

import { changePassword } from './change-password';
import { changePasswordSchema } from './credentials';

const mockSignIn = jest.fn();
const mockUpdate = jest.fn();

jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      signInWithPassword: (...args: unknown[]) => mockSignIn(...args),
      updateUser: (...args: unknown[]) => mockUpdate(...args),
    },
  },
}));

beforeEach(() => {
  mockSignIn.mockReset().mockResolvedValue({ error: null });
  mockUpdate.mockReset().mockResolvedValue({ error: null });
});

it('proves the current password before it sets the new one', async () => {
  expect(await changePassword('eu@email.com', 'antiga', 'NovaSenha10')).toBeNull();
  expect(mockSignIn).toHaveBeenCalledWith({ email: 'eu@email.com', password: 'antiga' });
  expect(mockUpdate).toHaveBeenCalledWith({
    password: 'NovaSenha10',
    current_password: 'antiga',
  });
});

it('changes nothing when the current password is wrong', async () => {
  mockSignIn.mockResolvedValue({ error: { code: 'invalid_credentials', message: 'no' } });
  expect(await changePassword('eu@email.com', 'errada', 'NovaSenha10')).toBe(
    strings.auth.currentPasswordWrong,
  );
  expect(mockUpdate).not.toHaveBeenCalled();
});

it('changes nothing without a connection', async () => {
  mockSignIn.mockResolvedValue({ error: { message: 'Network request failed' } });
  expect(await changePassword('eu@email.com', 'antiga', 'NovaSenha10')).toBe(
    strings.errors.network,
  );
  expect(mockUpdate).not.toHaveBeenCalled();
});

it('says why the server refused the new one', async () => {
  mockUpdate.mockResolvedValue({ error: { code: 'same_password', message: 'no' } });
  expect(await changePassword('eu@email.com', 'antiga', 'NovaSenha10')).toBe(
    strings.auth.samePassword,
  );
});

it('takes any current password, but asks the rules of the new one', () => {
  const valid = (current: string, password: string) =>
    changePasswordSchema.safeParse({ current, password }).success;

  expect(valid('abc', 'NovaSenha10')).toBe(true);
  expect(valid('', 'NovaSenha10')).toBe(false);
  expect(valid('abc', 'fraca')).toBe(false);
  expect(valid('NovaSenha10', 'NovaSenha10')).toBe(false);
});
