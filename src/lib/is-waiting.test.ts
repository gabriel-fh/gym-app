import { isWaiting } from './is-waiting';

describe('isWaiting', () => {
  it('waits before the fetch has started, which is how every screen opens', () => {
    expect(isWaiting({ isPending: true, fetchStatus: 'idle' })).toBe(true);
    expect(isWaiting({ isPending: true, fetchStatus: 'fetching' })).toBe(true);
  });

  it('does not wait on a network that is not there', () => {
    expect(isWaiting({ isPending: true, fetchStatus: 'paused' })).toBe(false);
  });

  it('is over once there is an answer or an error', () => {
    expect(isWaiting({ isPending: false, fetchStatus: 'fetching' })).toBe(false);
    expect(isWaiting({ isPending: false, fetchStatus: 'idle' })).toBe(false);
  });
});
