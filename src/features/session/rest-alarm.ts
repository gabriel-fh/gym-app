/** Every rest alarm of a session starts with this, so the session can sweep its own. */
export function restAlarmPrefix(sessionId: string): string {
  return `rest:${sessionId}:`;
}

/** The identifier a rest's alarm is booked under: the session and the rest's generation. */
export function restAlarmId(sessionId: string, restId: string): string {
  return `${restAlarmPrefix(sessionId)}${restId}`;
}
