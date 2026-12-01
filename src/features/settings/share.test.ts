import { setQueueOwner } from '@/lib/sync-queue';

import { ExportInterrupted, shareExport } from './export';

const mockDeleted: string[] = [];
const mockShared: string[] = [];

jest.mock('expo-file-system', () => ({
  File: class MockFile {
    constructor(private mockPath: string) {}
    get exists() {
      return true;
    }
    delete() {
      mockDeleted.push(this.mockPath);
    }
  },
}));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => {
    // The account changes while the phone answers whether it can share.
    jest
      .requireActual<typeof import('@/lib/sync-queue')>('@/lib/sync-queue')
      .setQueueOwner('other');
    return true;
  }),
  shareAsync: jest.fn(async (mockFile: string) => {
    mockShared.push(mockFile);
  }),
}));
jest.mock('@/lib/supabase', () => ({ supabase: { from: jest.fn() } }));

it('never shares a file once another account signed in, and removes it', async () => {
  setQueueOwner('me');

  await expect(
    shareExport({ path: 'file:///cache/gym.json', rows: 1, account: 'me' }),
  ).rejects.toBeInstanceOf(ExportInterrupted);

  expect(mockShared).toEqual([]);
  expect(mockDeleted).toEqual(['file:///cache/gym.json']);
});
