import { bookDay } from './day-reminders';

const mockLog: string[] = [];
let mockGranted = true;

jest.mock('@/lib/notifications', () => ({
  DAY_CHANNEL_ID: 'day',
  getNotificationPermission: async () => mockGranted,
  cancelScheduled: async (channel: string) => {
    mockLog.push(`clear ${channel}`);
  },
  scheduleReminder: async ({ title, channelId }: { title: string; channelId: string }) => {
    mockLog.push(`${channelId} ${title}`);
  },
}));
jest.mock('@/features/auth/session-provider', () => ({ useSession: () => ({}) }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('./use-diet', () => ({ useDiet: () => ({ diet: null }) }));

const at = new Date('2026-12-23T12:30:00');
const notice = (title: string) => ({ at, title, body: '' });

beforeEach(() => {
  mockLog.length = 0;
  mockGranted = true;
});

it('clears the last booking before the next, even when asked twice at once', async () => {
  await Promise.all([bookDay([notice('a')]), bookDay([notice('b')])]);
  expect(mockLog).toEqual(['clear day', 'day a', 'clear day', 'day b']);
});

it('leaves an identical booking alone', async () => {
  await bookDay([notice('c')]);
  await bookDay([notice('c')]);
  expect(mockLog).toEqual(['clear day', 'day c']);
});

it('clears everything when the reminders are off', async () => {
  await bookDay([notice('d')]);
  await bookDay([]);
  expect(mockLog).toEqual(['clear day', 'day d', 'clear day']);
});

it('books nothing without permission, and books once it is given', async () => {
  mockGranted = false;
  await bookDay([notice('e')]);
  expect(mockLog).toEqual([]);
  mockGranted = true;
  await bookDay([notice('e')]);
  expect(mockLog).toEqual(['clear day', 'day e']);
});
