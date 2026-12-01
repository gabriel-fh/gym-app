import type { CoachMessage } from './use-coach';

/** A question sent from here, with its answer as it arrived, until the stored turns hold both. */
export type Sent = {
  question: string;
  sendId: string;
  threadId: string;
  userId: string | undefined;
  answer: string;
};

/** Which of a send's turns are not stored yet: each is checked on its own. */
export function unstored(sent: Sent, messages: CoachMessage[]) {
  return {
    question: !messages.some((message) => message.id === sent.sendId),
    answer: !messages.some((message) => message.replyTo === sent.sendId),
  };
}
