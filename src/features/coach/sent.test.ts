import { unstored, type Sent } from './sent';
import type { CoachMessage } from './use-coach';

const sent: Sent = {
  question: 'q',
  sendId: 's1',
  threadId: 't',
  userId: 'u',
  answer: 'a',
  origin: null,
};
const turn = (id: string, role: 'user' | 'assistant', replyTo: string | null = null) =>
  ({
    id,
    role,
    content: id,
    at: '2026-12-01T12:00:00Z',
    replyTo,
    origin: null,
  }) satisfies CoachMessage;

describe('turns sent from here', () => {
  it('keeps both until stored', () => {
    expect(unstored(sent, [])).toEqual({ question: true, answer: true });
  });

  it('lets the question go while the answer is still on its way', () => {
    expect(unstored(sent, [turn('s1', 'user')])).toEqual({ question: false, answer: true });
  });

  it('lets both go once the answer names the question', () => {
    expect(unstored(sent, [turn('s1', 'user'), turn('r1', 'assistant', 's1')])).toEqual({
      question: false,
      answer: false,
    });
  });

  it('is not fooled by an answer to another question', () => {
    expect(unstored(sent, [turn('s1', 'user'), turn('r9', 'assistant', 's9')]).answer).toBe(true);
  });
});
