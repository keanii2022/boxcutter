// The "What to say" message for the first 10 customers, in a few tones.
// No imports on purpose: node --test runs this file directly, and the '@/' alias doesn't resolve there.
// Every tone opens with a greeting forPersonIn can put a name into, and keeps the price line right after its first sentence,
// so the price chip and the per-person Text buttons work the same whichever tone is picked.

export type MessageLang = 'en' | 'es';

export const TONES = ['friendly', 'short', 'neighbor', 'pro'] as const;
export type Tone = (typeof TONES)[number];
export const DEFAULT_TONE: Tone = 'friendly';

export const isTone = (value: unknown): value is Tone => TONES.includes(value as Tone);

const LABELS: Record<Tone, [string, string]> = {
  friendly: ['Friendly', 'Amigable'],
  short: ['Short', 'Corto'],
  neighbor: ['Neighborly', 'De vecino'],
  pro: ['Professional', 'Profesional'],
};

export const toneLabel = (tone: Tone, lang: MessageLang) => LABELS[tone][lang === 'es' ? 1 : 0];

/** Each tone as [opening sentence, the rest], in English then Spanish. The price line goes between them. */
const WORDS: Record<Tone, (what: string) => [[string, string], [string, string]]> = {
  friendly: (what) => [
    [`Hi! I’m starting ${what} and I’m looking for my first few customers.`, `¡Hola! Estoy empezando ${what} y busco a mis primeros clientes.`],
    [
      'If you or someone you know could use it, I’d love the chance. Honest feedback is welcome too.',
      'Si tú o alguien que conoces lo necesita, me encantaría la oportunidad. También me sirven tus comentarios sinceros.',
    ],
  ],
  short: (what) => [
    [`Hi! I just started ${what}.`, `¡Hola! Acabo de empezar ${what}.`],
    ['Know anyone who could use it?', '¿Conoces a alguien que lo necesite?'],
  ],
  neighbor: (what) => [
    [`Hey! I’m starting ${what} right here in the neighborhood.`, `¡Hola! Estoy empezando ${what} aquí en el vecindario.`],
    [
      'I’d love to help folks nearby first, so if you or a neighbor could use it, just let me know.',
      'Me encantaría ayudar primero a la gente de aquí cerca, así que si tú o algún vecino lo necesita, avísame.',
    ],
  ],
  pro: (what) => [
    [`Hello! I’m launching ${what} and taking on my first clients.`, `¡Hola! Estoy lanzando ${what} y aceptando a mis primeros clientes.`],
    [
      'If it could help you or someone you know, I’d be glad to share more details. Thank you!',
      'Si te puede servir a ti o a alguien que conozcas, con gusto te doy más detalles. ¡Gracias!',
    ],
  ],
};

/** The suggested message, without anyone's name. priceLine is the whole price sentence, or '' to leave the price out. */
export function toneMessage({ tone, what, owner, priceLine, lang }: {
  tone: Tone; what: string; owner: string; priceLine: string; lang: MessageLang;
}): string {
  const es = lang === 'es' ? 1 : 0;
  const [opening, rest] = WORDS[isTone(tone) ? tone : DEFAULT_TONE](what || (es ? 'algo nuevo' : 'something new'));
  const lines = [opening[es], priceLine, rest[es]].filter(Boolean);
  return `${lines.join(' ')}${owner ? `\n\n${owner}` : ''}`;
}

const GREETING = /^(hi|hey|hello|¡?hola)( there| all| everyone| a todos)?[!,.]\s*/i;
const PRICE_LINE = /[^\S\n]*(?:My starting price is|Mi precio inicial es) \$[\d,.]+[^.!?\n]*[.!?]/i;

export const hasPriceLine = (text: string) => PRICE_LINE.test(text);

export const withoutPriceLine = (text: string) => text.replace(PRICE_LINE, '');

/** Puts the price line back where the suggested message has it: right after the first sentence. */
export function withPriceLine(text: string, sentence: string): string {
  if (hasPriceLine(text)) return text.replace(PRICE_LINE, ` ${sentence}`);
  const start = text.match(GREETING)?.[0].length ?? 0;
  const end = text.slice(start).search(/[.!?](?=\s|$)/);
  const paragraph = text.indexOf('\n');
  const at = end >= 0 ? start + end + 1 : paragraph >= 0 ? paragraph : text.length;
  return `${text.slice(0, at)} ${sentence}${text.slice(at)}`;
}

/** The shared message with their name in the greeting: "Hi Sam! I'm starting…". */
export function forPersonIn(text: string, name: string, lang: MessageLang): string {
  const who = name.trim();
  if (!who) return text;
  const greeting = text.match(GREETING);
  if (!greeting) return lang === 'es' ? `¡Hola, ${who}! ${text}` : `Hi ${who}! ${text}`;
  if (/hola/i.test(greeting[1])) return `¡Hola, ${who}! ${text.slice(greeting[0].length)}`;
  const word = greeting[1].charAt(0).toUpperCase() + greeting[1].slice(1).toLowerCase();
  return `${word} ${who}! ${text.slice(greeting[0].length)}`;
}
