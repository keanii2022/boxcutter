// "Paste their message": the shared shape of a reply written for the customer's exact message.
// No imports on purpose: the reply route (server) and the helper (browser) both use it, and lang.ts is client-only.

/** Longest pasted message that gets sent on; anything past it is cut before the call. */
export const PASTE_MAX = 1500;

export interface PastedReply {
  /** How they come across, in a few words: "Annoyed but polite". */
  toneRead: string;
  /** What they're actually asking for, in one line. */
  wants: string;
  /** The message to send back, signed like the cards. */
  reply: string;
}

const READ_MAX = 160;
const REPLY_MAX = 1500;

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/**
 * Checks what came back from the writer before anyone sees it. Null means it doesn't fit and the card
 * suggestion takes over: missing parts, too long, left-in placeholders like "[Name]", or a mention of AI.
 */
export function readPastedReply(raw: unknown): PastedReply | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const toneRead = text(r.tone_read);
  const wants = text(r.what_they_want);
  const reply = text(r.reply);
  if (!toneRead || !wants || !reply) return null;
  if (toneRead.length > READ_MAX || wants.length > READ_MAX || reply.length > REPLY_MAX) return null;
  if (/\[[^\]]*\]|\{[^}]*\}/.test(reply) || /\b(AI|A\.I|IA)\b/.test(`${toneRead} ${wants} ${reply}`)) return null;
  return { toneRead, wants, reply };
}
