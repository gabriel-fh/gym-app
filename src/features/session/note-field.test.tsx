import { act, fireEvent, render } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import { strings } from '@/strings';

import { NoteField, NOTE_SAVE_MS } from './note-field';

const mockSaveNote = jest.fn();

jest.mock('expo-router', () => ({ DarkTheme: { colors: {} }, DefaultTheme: { colors: {} } }));
jest.mock('./store', () => ({
  useSessionStore: (pick: (state: unknown) => unknown) => pick({ saveNote: mockSaveNote }),
}));

let appChanged: (status: AppStateStatus) => void = () => undefined;

beforeEach(() => {
  jest.useFakeTimers();
  mockSaveNote.mockClear();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    appChanged = listener as typeof appChanged;
    return { remove: jest.fn() } as never;
  });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

async function typed(...texts: string[]) {
  const screen = await render(<NoteField exerciseId="se-a" initial="" />);
  for (const text of texts) {
    await act(async () => {
      fireEvent.changeText(screen.getByLabelText(strings.session.note), text);
    });
  }
  return screen;
}

describe('note of the exercise', () => {
  it('is saved when the screen is left with the field still focused', async () => {
    const screen = await typed('Usar magnésio ');

    await act(async () => {
      screen.unmount();
    });

    expect(mockSaveNote.mock.calls).toEqual([['se-a', 'Usar magnésio']]);
  });

  it('is saved once when the typing stops, with no blur', async () => {
    await typed('Usar', 'Usar magnésio');
    expect(mockSaveNote).not.toHaveBeenCalled();

    await act(async () => {
      jest.advanceTimersByTime(NOTE_SAVE_MS);
    });

    expect(mockSaveNote.mock.calls).toEqual([['se-a', 'Usar magnésio']]);
  });

  it('is saved when the app leaves the front', async () => {
    await typed('Usar magnésio');

    await act(async () => {
      appChanged('background');
    });

    expect(mockSaveNote.mock.calls).toEqual([['se-a', 'Usar magnésio']]);
  });

  it('is saved on blur, and not again on the way out', async () => {
    const screen = await typed('Usar magnésio');

    await act(async () => {
      fireEvent(screen.getByLabelText(strings.session.note), 'blur');
    });
    await act(async () => {
      screen.unmount();
    });

    expect(mockSaveNote.mock.calls).toEqual([['se-a', 'Usar magnésio']]);
  });

  it('writes nothing when nothing was typed', async () => {
    const screen = await render(<NoteField exerciseId="se-a" initial="Usar magnésio" />);

    await act(async () => {
      fireEvent(screen.getByLabelText(strings.session.note), 'blur');
    });
    await act(async () => {
      screen.unmount();
    });

    expect(mockSaveNote).not.toHaveBeenCalled();
  });
});
