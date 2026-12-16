// The line a real owner sees for one chat answer from /api/jack-work/chat. Pure, so node:test can load it.
type Lang = 'en' | 'es';

const LINES: Record<'signin' | 'tooLong' | 'unreachable', Record<Lang, string>> = {
  signin: {
    en: "You're signed out. Sign in again and ask me once more.",
    es: 'Se cerró tu sesión. Vuelve a entrar y pregúntame otra vez.',
  },
  tooLong: {
    en: "That message is too long for me. Try a shorter one.",
    es: 'Ese mensaje es muy largo para mí. Prueba con uno más corto.',
  },
  unreachable: {
    en: "I couldn't reach your account just now. Try me again in a minute.",
    es: 'No pude llegar a tu cuenta ahora mismo. Inténtalo de nuevo en un minuto.',
  },
};

/** The server's own reply whenever it sends one (cap used up, Gmail sign-in expired, ...), else an honest line for the failure. */
export function chatReplyLine(status: number | null, body: unknown, lang: Lang): string {
  const { reply, error } = (body && typeof body === 'object' ? body : {}) as { reply?: unknown; error?: unknown };
  if (typeof reply === 'string' && reply.trim()) return reply;
  if (status === 401 || error === 'signin') return LINES.signin[lang];
  if (status === 413 || error === 'too large') return LINES.tooLong[lang];
  return LINES.unreachable[lang];
}
