import { fireEvent, render, screen } from '@testing-library/react-native';

import { strings } from '@/strings';

import { Answer } from './answer';
import { blocksOf, plainOf, spokenOf } from './answer-model';
import { CopyAnswer } from './copy-answer';

const mockCopied: string[] = [];

jest.mock('expo-clipboard', () => ({
  setStringAsync: async (text: string) => mockCopied.push(text) > 0,
}));

jest.mock('expo-router', () => ({ DarkTheme: { colors: {} }, DefaultTheme: { colors: {} } }));

const ANSWER = `Hoje é o **Treino A**.

- **Barra pronada:** 4x de 3 a 5 reps
- **Flexão:** 4x de 8 a 12 reps

Mantenha a carga.`;

it('reads bold, lists and paragraphs', () => {
  expect(blocksOf(ANSWER)).toEqual([
    {
      kind: 'text',
      spans: [
        { text: 'Hoje é o ', strong: false },
        { text: 'Treino A', strong: true },
        { text: '.', strong: false },
      ],
    },
    {
      kind: 'item',
      marker: null,
      spans: [
        { text: 'Barra pronada:', strong: true },
        { text: ' 4x de 3 a 5 reps', strong: false },
      ],
    },
    {
      kind: 'item',
      marker: null,
      spans: [
        { text: 'Flexão:', strong: true },
        { text: ' 4x de 8 a 12 reps', strong: false },
      ],
    },
    { kind: 'text', spans: [{ text: 'Mantenha a carga.', strong: false }] },
  ]);
});

it('takes other marks out, and leaves a multiplication alone', () => {
  expect(plainOf('## Hoje\n1. *Barra* 4*5 e 3*8\n2) `Flexão`\n---\nFim')).toBe(
    'Hoje\n\n1. Barra 4*5 e 3*8\n2. Flexão\n\nFim',
  );
});

it('never shows an asterisk while the answer arrives', () => {
  for (let end = 1; end <= ANSWER.length; end += 1) {
    const text = plainOf(ANSWER.slice(0, end));
    expect(text.replace(/\*$/, '')).not.toContain('*');
  }
});

it('cleans an answer stored before the rule', () => {
  expect(plainOf('Barra 4x5 – manter carga. 💪')).toBe('Barra 4x5, manter carga.');
});

it('is said with a stop at each line', () => {
  expect(spokenOf(ANSWER)).toBe(
    'Hoje é o Treino A.\nBarra pronada: 4x de 3 a 5 reps.\nFlexão: 4x de 8 a 12 reps.\nMantenha a carga.',
  );
});

it('draws the words without marks and copies them the same way', async () => {
  await render(
    <>
      <Answer text={ANSWER} />
      <CopyAnswer text={plainOf(ANSWER)} />
    </>,
  );
  expect(screen.getByText('Barra pronada:')).toBeTruthy();
  expect(screen.queryByText(/\*/)).toBeNull();

  await fireEvent.press(screen.getByText(strings.coach.copy));
  expect(await screen.findByText(strings.coach.copied)).toBeTruthy();
  expect(mockCopied).toEqual([
    'Hoje é o Treino A.\n\n- Barra pronada: 4x de 3 a 5 reps\n- Flexão: 4x de 8 a 12 reps\n\nMantenha a carga.',
  ]);
});
