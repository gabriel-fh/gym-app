import { appStorage, migrateStorage, STORAGE_SCHEMA_VERSION } from './storage';

describe('storage migration', () => {
  beforeEach(() => appStorage.clearAll());

  it('an incompatible build drops the cache but keeps the queue and the workout in progress', () => {
    appStorage.set('storage.schemaVersion', STORAGE_SCHEMA_VERSION - 1);
    appStorage.set('sync.queue', '[{"table":"sessions"}]');
    appStorage.set('session.draft', '{"id":"a"}');
    appStorage.set('some.cache', 'stale');

    migrateStorage();

    expect(appStorage.getString('sync.queue')).toBe('[{"table":"sessions"}]');
    expect(appStorage.getString('session.draft')).toBe('{"id":"a"}');
    expect(appStorage.getString('some.cache')).toBeUndefined();
    expect(appStorage.getNumber('storage.schemaVersion')).toBe(STORAGE_SCHEMA_VERSION);
  });
});
