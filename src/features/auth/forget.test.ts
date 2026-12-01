import { queryClient } from '@/lib/query-client';
import { appStorage } from '@/lib/storage';
import { enqueue, readQueue, setQueueOwner, clearQueue } from '@/lib/sync-queue';

import { forgetAccount, profileKey } from './forget';

jest.mock('@react-native-community/netinfo', () => ({
  addEventListener: jest.fn(),
  fetch: jest.fn(),
}));

describe('forgetAccount', () => {
  it('drops what was read for the account and keeps what it wrote', () => {
    setQueueOwner('a');
    clearQueue();
    enqueue('body_metrics', '2026-12-01', { weight_kg: 80 }, null);
    queryClient.setQueryData(['today', 'a'], { plan: 1 });
    appStorage.set(profileKey('a'), '{"id":"a"}');
    appStorage.set(profileKey('b'), '{"id":"b"}');
    appStorage.set('query.cache', '{"clientState":{}}');

    forgetAccount('a');

    expect(queryClient.getQueryData(['today', 'a'])).toBeUndefined();
    expect(appStorage.getString(profileKey('a'))).toBeUndefined();
    expect(appStorage.getString('query.cache')).toBeUndefined();
    expect(appStorage.getString(profileKey('b'))).toBe('{"id":"b"}');
    expect(readQueue()).toHaveLength(1);
    expect(readQueue()[0].owner).toBe('a');
  });
});
