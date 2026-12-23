import { strings } from '@/strings';

import { recoveryCodeSchema } from './credentials';
import { codeDigits, sendRecoveryCode, verifyRecoveryCode } from './recovery';

const mockReset = jest.fn();
const mockVerify = jest.fn();

jest.mock('expo-linking', () => ({ createURL: (path: string) => `gymapp://${path}` }));

jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      resetPasswordForEmail: (...args: unknown[]) => mockReset(...args),
      verifyOtp: (...args: unknown[]) => mockVerify(...args),
    },
  },
}));

beforeEach(() => {
  mockReset.mockReset().mockResolvedValue({ error: null });
  mockVerify.mockReset().mockResolvedValue({ error: null });
});

it('keeps only the digits of what was typed or pasted', () => {
  expect(codeDigits(' 123 456\n')).toBe('123456');
  expect(codeDigits('12345678901234')).toHaveLength(10);
});

it('takes a code of six digits or more', () => {
  expect(recoveryCodeSchema.safeParse({ code: '12345' }).success).toBe(false);
  expect(recoveryCodeSchema.safeParse({ code: '123456' }).success).toBe(true);
  expect(recoveryCodeSchema.safeParse({ code: '12345678' }).success).toBe(true);
});

it('asks for the code of the email as typed, without the spaces around it', async () => {
  expect(await sendRecoveryCode(' eu@email.com ')).toBeNull();
  expect(mockReset).toHaveBeenCalledWith('eu@email.com', { redirectTo: 'gymapp://auth/recovery' });
});

it('trades the code for a session', async () => {
  expect(await verifyRecoveryCode('eu@email.com', '123456')).toBeNull();
  expect(mockVerify).toHaveBeenCalledWith({
    email: 'eu@email.com',
    token: '123456',
    type: 'recovery',
  });
});

it('says the code is wrong or old, and never talks about a link', async () => {
  mockVerify.mockResolvedValue({ error: { code: 'otp_expired', message: 'Token has expired' } });
  expect(await verifyRecoveryCode('eu@email.com', '123456')).toBe(strings.auth.codeInvalid);
});

it('says to wait when too many were asked for', async () => {
  mockReset.mockResolvedValue({ error: { code: 'over_email_send_rate_limit', message: 'wait' } });
  expect(await sendRecoveryCode('eu@email.com')).toBe(strings.auth.tooManyRequests);
});
