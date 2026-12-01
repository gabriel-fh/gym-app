const mockListeners: (() => boolean)[] = [];

jest.mock('react-native', () => ({
  BackHandler: {
    addEventListener: (_: string, listener: () => boolean) => {
      mockListeners.push(listener);
      return {
        remove: () => mockListeners.splice(mockListeners.indexOf(listener), 1),
      };
    },
  },
}));

import { markClosed, markOpen, pressBack, sheetId } from './sheet-back';

describe('back closes the sheet on top', () => {
  it('lets back through when no sheet is open', () => {
    expect(pressBack()).toBe(false);
    expect(mockListeners).toHaveLength(0);
  });

  it('closes the newest sheet first and listens only while one is open', () => {
    const first = sheetId();
    const second = sheetId();
    const closed: number[] = [];

    markOpen(first, () => {
      closed.push(first);
      markClosed(first);
    });
    markOpen(second, () => {
      closed.push(second);
      markClosed(second);
    });
    expect(mockListeners).toHaveLength(1);

    expect(mockListeners[0]()).toBe(true);
    expect(closed).toEqual([second]);

    expect(mockListeners[0]()).toBe(true);
    expect(closed).toEqual([second, first]);
    expect(mockListeners).toHaveLength(0);
  });

  it('counts a sheet opened twice once', () => {
    const id = sheetId();
    let dismissed = 0;

    markOpen(id, () => {
      dismissed += 1;
      markClosed(id);
    });
    markOpen(id, () => {
      dismissed += 1;
      markClosed(id);
    });

    expect(pressBack()).toBe(true);
    expect(dismissed).toBe(1);
    expect(pressBack()).toBe(false);
  });

  it('forgets a sheet that went away without being dismissed', () => {
    const id = sheetId();
    markOpen(id, () => undefined);
    markClosed(id);

    expect(pressBack()).toBe(false);
    expect(mockListeners).toHaveLength(0);
  });
});
