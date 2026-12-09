// How much Jack does without asking. One list so Account and Permissions always use the same names.
export const LEVELS = [
  { level: 1, name: 'Asks first', line: 'Every message waits for your OK.' },
  { level: 2, name: 'Handles the routine', line: 'Everyday replies and reminders on his own. He tells you after.' },
  { level: 3, name: 'Runs it', line: 'Follow-ups and posts go out on his own.' },
] as const;
