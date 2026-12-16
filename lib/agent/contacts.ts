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

// Mail providers deliver pat+shop@ to pat@, and Gmail ignores dots in the name, so the list must match all of them.
function emailInbox(contact: string): string {
  const address = /<([^<>]+)>/.exec(contact)?.[1] ?? contact.replace(/^mailto:/, '');
  const at = address.lastIndexOf('@');
  let name = address.slice(0, at);
  let domain = address.slice(at + 1);
  const untagged = name.split('+')[0];
  if (untagged !== '') name = untagged;
  if (domain === 'googlemail.com') domain = 'gmail.com';
  if (domain === 'gmail.com') name = name.replaceAll('.', '');
  return `${name}@${domain}`;
}

function inboxKey(contact: string): string {
  return contact.includes('@') ? emailInbox(contact) : contact;
}

export function onDoNotContact(recipients: readonly string[], doNotContact: readonly string[], optedOut: readonly string[]): string[] {
  const stopped = new Set(uniqueContacts([...doNotContact, ...optedOut]).map(inboxKey));
  return uniqueContacts(recipients).filter((recipient) => stopped.has(inboxKey(recipient)));
}

const STOP_WORDS = new Set(['stop', 'stopall', 'unsubscribe', 'cancel', 'end', 'quit', 'optout', 'alto', 'parar', 'baja', 'cancelar', 'basta']);
// Text is accent-free by the time these are checked.
const STOP_PHRASES = [
  'stop texting', 'stop messaging', 'stop contacting', 'stop emailing', 'stop calling', 'stop sending',
  'do not contact', 'dont contact', 'do not text', 'dont text', 'do not message', 'dont message', 'do not email', 'dont email',
  'no more texts', 'no more messages', 'no more emails', 'remove me', 'take me off', 'opt out', 'unsubscribe', 'leave me alone',
  'no me escriba', 'no me contacte', 'no mas mensajes', 'no me mande', 'no me envie',
  'quitenme', 'sacame', 'saquenme', 'dejenme en paz', 'dejame en paz',
];
const STOP_PATTERNS = [
  // "No dejen de avisarme" means keep writing, and "no deja de hacer ruido" is about the bike.
  /(?<!\bno )\b(?:deja|dejen|dejes|dejan|dejar|para|paren|parar)\s+de\s+(?:escrib|mand|envi|contact|llam|textear|mensaje|molest)/,
  /\bno (?:quiero|queremos|quiere|deseo) (?:\w+ ){0,3}(?:mensajes|correos|textos|emails|llamadas)\b/,
];
const SHORT_STOP_WORDS = new Set(['stop', 'stopall', 'unsubscribe', 'optout', 'parar', 'basta', 'alto']);
const POLITE_FILLER = new Set([
  'please', 'pls', 'plz', 'now', 'it', 'me', 'already', 'just', 'thanks', 'thank', 'you', 'ok', 'okay',
  'messages', 'msgs', 'texts', 'emails',
  'ya', 'por', 'favor', 'porfa', 'ahora', 'gracias', 'mensajes', 'correos',
]);

export function isStopRequest(text: string): boolean {
  const plain = text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[​-‍⁠﻿­]/g, '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (STOP_WORDS.has(plain.replaceAll(' ', ''))) return true;
  if (STOP_PHRASES.some((phrase) => plain.includes(phrase)) || STOP_PATTERNS.some((pattern) => pattern.test(plain))) return true;
  // "Stop please" and "STOP STOP STOP" count; "Stop by anytime" or "bus stop" do not.
  const words = plain.split(' ');
  return words.some((word) => SHORT_STOP_WORDS.has(word)) && words.every((word) => STOP_WORDS.has(word) || SHORT_STOP_WORDS.has(word) || POLITE_FILLER.has(word));
}

export function isReachable(raw: string): boolean {
  const contact = normalizeContact(raw);
  return contact.includes('@') ? /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact) : contact.length >= 10 && contact.length <= 15;
}
