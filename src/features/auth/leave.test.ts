import { leaveAccount } from './leave';

const mockSignOut = jest.fn();
const mockForget = jest.fn();
const mockImages = { done: jest.fn(), cancel: jest.fn() };

jest.mock('@/lib/supabase', () => ({
  supabase: { auth: { signOut: () => mockSignOut() } },
}));
jest.mock('@/features/coach/current-thread', () => ({ startNewThread: jest.fn() }));
jest.mock('./forget', () => ({ forgetAccount: (id: string) => mockForget(id) }));
jest.mock('@/features/exercises/image-cache', () => ({
  beginLeavingImages: () => mockImages,
}));

describe('leaveAccount', () => {
  beforeEach(() => jest.clearAllMocks());

  it('forgets the account and empties the pictures once it is left', async () => {
    mockSignOut.mockResolvedValue({ error: null });

    await expect(leaveAccount('a')).resolves.toBe(true);
    expect(mockForget).toHaveBeenCalledWith('a');
    expect(mockImages.done).toHaveBeenCalled();
    expect(mockImages.cancel).not.toHaveBeenCalled();
  });

  it('keeps everything when the server answers with an error', async () => {
    mockSignOut.mockResolvedValue({ error: new Error('503') });

    await expect(leaveAccount('a')).resolves.toBe(false);
    expect(mockForget).not.toHaveBeenCalled();
    expect(mockImages.cancel).toHaveBeenCalled();
    expect(mockImages.done).not.toHaveBeenCalled();
  });

  it('keeps everything when the sign out throws', async () => {
    mockSignOut.mockRejectedValue(new Error('offline'));

    await expect(leaveAccount('a')).resolves.toBe(false);
    expect(mockForget).not.toHaveBeenCalled();
    expect(mockImages.cancel).toHaveBeenCalled();
  });

  it('leaves once when tapped twice', async () => {
    mockSignOut.mockResolvedValue({ error: null });

    const [first, second] = await Promise.all([leaveAccount('a'), leaveAccount('a')]);

    expect([first, second]).toEqual([true, true]);
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(mockImages.done).toHaveBeenCalledTimes(1);
  });
});
