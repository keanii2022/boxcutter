export function normalizeContact(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  if (trimmed.includes('@')) return trimmed;
  const digits = trimmed.replace(/\D/g, '');
  // US numbers show up both with and without the leading country code.
  return digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits;
}

export function uniqueContacts(list: readonly string[]): string[] {
  return [...new Set(list.map(normalizeContact))].filter((contact) => contact !== '');
}

export function onDoNotContact(recipients: readonly string[], doNotContact: readonly string[], optedOut: readonly string[]): string[] {
  const stopped = new Set(uniqueContacts([...doNotContact, ...optedOut]));
  return uniqueContacts(recipients).filter((recipient) => stopped.has(recipient));
}

const STOP_WORDS = new Set(['stop', 'stopall', 'unsubscribe', 'cancel', 'end', 'quit', 'optout', 'alto', 'parar', 'baja', 'cancelar']);
const STOP_PHRASES = [
  'stop texting', 'stop messaging', 'stop contacting', 'stop emailing', 'stop calling',
  'do not contact', 'dont contact', 'do not text', 'dont text', 'remove me', 'take me off', 'opt out', 'unsubscribe',
  'no me escriban', 'no me escribas', 'no me contacten', 'no me contactes', 'dejen de', 'deja de', 'no mas mensajes', 'no más mensajes',
  'no me manden', 'no me mandes', 'no me envien', 'no me envíen', 'no me envies', 'no me envíes',
  'quitenme', 'quítenme', 'sacame', 'sácame', 'saquenme', 'sáquenme',
];

export function isStopRequest(text: string): boolean {
  const plain = text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[​-‍⁠﻿]/g, '')
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (STOP_WORDS.has(plain.replaceAll(' ', '')) || STOP_PHRASES.some((phrase) => plain.includes(phrase))) return true;
  // "Stop please" counts; a longer sentence with "stop" in it ("stop by at 3") does not.
  const words = plain.split(' ');
  return words.length <= 3 && words.some((word) => SHORT_STOP_WORDS.has(word));
}

const SHORT_STOP_WORDS = new Set(['stop', 'unsubscribe', 'parar']);

export function isReachable(raw: string): boolean {
  const contact = normalizeContact(raw);
  return contact.includes('@') ? /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact) : contact.length >= 10 && contact.length <= 15;
}
