import { tr } from './lang';

// How much Jack does without asking. One list so Account and Permissions always use the same names.
export const levels = () => [
  { level: 1, name: tr('Asks first', 'Pregunta primero'), line: tr('Every message waits for your OK.', 'Cada mensaje espera tu OK.') },
  { level: 2, name: tr('Handles the routine', 'Se encarga de lo de siempre'), line: tr('Everyday replies and reminders on his own. He tells you after.', 'Respuestas y recordatorios de todos los días por su cuenta. Te avisa después.') },
  { level: 3, name: tr('Runs it', 'Lo lleva todo'), line: tr('Follow-ups and posts go out on his own.', 'Seguimientos y publicaciones salen por su cuenta.') },
] as const;
