// The fixed template behind "A day with Jack": the same beats every time, filled with the owner's own answers.
import type { Lang } from '@/lib/portal/lang';
import type { ReachChannel, SaleShape } from '@/lib/portal/types';

export interface DayAnswers {
  name: string;
  business: string;
  sells: string;
  one: string;
  channel: ReachChannel;
  shape: SaleShape;
}

export interface Beat {
  time: string;
  who: 'in' | 'jack' | 'event' | 'note';
  tag?: string;
  text: string;
  sign?: string;
}

/** Typed with an article ("a pair", "una cita"); the template adds its own. */
export const bareOne = (one: string) => one.trim().replace(/^(a|an|one|un|una|uno)\s+/i, '');

function pluralWordEn(word: string) {
  if (/(s|x|z|ch|sh)$/i.test(word)) return `${word}es`;
  if (/[^aeiou]y$/i.test(word)) return `${word.slice(0, -1)}ies`;
  return `${word}s`;
}

function pluralWordEs(word: string) {
  if (/[aeiouáéó]$/i.test(word)) return `${word}s`;
  if (/z$/i.test(word)) return `${word.slice(0, -1)}ces`;
  if (/[sx]$/i.test(word)) return word;
  if (/ión$/i.test(word)) return `${word.slice(0, -3)}iones`;
  if (/[lrndjy]$/i.test(word)) return `${word}es`;
  // Borrowed words keep a plain s in Spanish ("tickets", "clubs").
  return `${word}s`;
}

/** "pair of shoes" -> "pairs of shoes"; Spanish plurals every word before "de" so adjectives agree ("limpiezas profundas"). */
export function plural(one: string, lang: Lang) {
  const [head, ...rest] = one.split(lang === 'es' ? / (?=de )/i : / (?=of )/i);
  const words = head.split(' ');
  const many =
    lang === 'es'
      ? words.map(pluralWordEs)
      : [...words.slice(0, -1), pluralWordEn(words[words.length - 1])];
  return [many.join(' '), ...rest].join(' ');
}

/** Spanish gender is a guess from the ending; most nouns follow it. */
function withArticle(one: string, lang: Lang) {
  const head = one.split(' ')[0];
  if (lang === 'es') return `${/(a|ión|dad|tud|umbre)$/i.test(head) ? 'una' : 'un'} ${one}`;
  return `${/^[aeiou]/i.test(one) ? 'an' : 'a'} ${one}`;
}

export function dayBeats(a: DayAnswers, lang: Lang): Beat[] {
  const tx = (en: string, es: string) => (lang === 'es' ? es : en);
  const { name: N, business: B, sells } = a;
  const one = a.one;
  const ones = plural(one, lang);
  const aOne = withArticle(one, lang);
  const count = (n: number) => `${n} ${n === 1 ? one : ones}`;
  const sign = `– ${N}, ${B}`;
  const noteTag = tx(`Jack to ${N}`, `Jack para ${N}`);

  const opener: Beat[] =
    a.channel === 'calls'
      ? [{ time: '7:52 AM', who: 'event', text: tx('Missed call. Jack texted them back in a minute.', 'Llamada perdida. Jack le respondió por mensaje en un minuto.') }]
      : a.channel === 'walkins'
        ? [{ time: '7:52 AM', who: 'event', text: tx('Yesterday’s walk-in left a number. Jack followed up by text.', 'Quien pasó ayer dejó su número. Jack le escribió.') }]
        : [];
  const inTag = a.channel === 'dms' ? 'DM' : tx('Text', 'Mensaje');

  const byShape: Record<SaleShape, { ask: string; reply: string; event: string; note: string; review: string }> = {
    job: {
      ask: tx(`Hi! Could you come out Thursday for ${aOne}?`, `¡Hola! ¿Puedes venir el jueves? Necesito ${aOne}.`),
      reply: tx('Morning! Thursday at 10 or 2 works. Want me to hold one for you?', '¡Buenos días! El jueves a las 10 o a las 2. ¿Te aparto un horario?'),
      event: tx(`${B} quote Q-0007 sent: ${count(1)}`, `Cotización Q-0007 de ${B} enviada: ${count(1)}`),
      note: tx(`${N}, Tuesday’s quote said yes. I put it on Friday.`, `${N}, la cotización del martes dijo que sí. La puse para el viernes.`),
      review: tx(`Thanks again for having ${B} out today! Would you leave a quick review? Honest feedback really helps.`, `¡Gracias otra vez por elegir a ${B} hoy! ¿Nos dejas una reseña rápida? Tu opinión sincera ayuda mucho.`),
    },
    order: {
      ask: tx(`Hi! Can I order ${count(2)} for Saturday?`, `¡Hola! ¿Puedo pedir ${count(2)} para el sábado?`),
      reply: tx(`Yes! ${count(2)} for Saturday, ready by noon. Want me to lock it in?`, `¡Claro! ${count(2)} para el sábado. Tu pedido queda listo al mediodía. ¿Lo confirmo?`),
      event: tx(`${B} order #0007 confirmed: ${count(2)}, Saturday`, `Pedido #0007 de ${B} confirmado: ${count(2)}, sábado`),
      note: tx(`${N}, Saturday is up to ${count(14)} across 5 orders.`, `${N}, el sábado ya va en ${count(14)} en 5 pedidos.`),
      review: tx(`Thanks for ordering from ${B}! Would you leave a quick review? Honest feedback really helps.`, `¡Gracias por tu pedido a ${B}! ¿Nos dejas una reseña rápida? Tu opinión sincera ayuda mucho.`),
    },
    item: {
      ask: tx(`Hi! Is the ${one} from your post still available?`, `¡Hola! Vi tu publicación. ¿Todavía tienes ${aOne}?`),
      reply: tx('Yes, still here! Want me to hold it for you until 6?', `¡Sí, todavía hay! ¿Te aparto ${aOne} hasta las 6?`),
      event: tx(`${B} payment link sent: ${count(1)}`, `Link de pago de ${B} enviado: ${count(1)}`),
      note: tx(`${N}, you just sold ${count(3)}. That’s 7 this week.`, `${N}, acabas de vender ${count(3)}. Van 7 esta semana.`),
      review: tx(`Thanks for buying from ${B}! Would you leave a quick review? Honest feedback really helps.`, `¡Gracias por comprarle a ${B}! ¿Nos dejas una reseña rápida? Tu opinión sincera ayuda mucho.`),
    },
    appointment: {
      ask: tx(`Hi! Any openings Thursday for ${aOne}?`, `¡Hola! ¿Tienes espacio el jueves para ${aOne}?`),
      reply: tx('Morning! Thursday at 10 or 2 works. Want me to book you in?', '¡Buenos días! El jueves a las 10 o a las 2. ¿Cuál te aparto?'),
      event: tx(`${B} reminder sent for tomorrow’s 9:30 ${one}`, `Recordatorio de ${B} enviado: ${one} de mañana a las 9:30`),
      note: tx(`${N}, Thursday is fully booked now: ${count(6)}.`, `${N}, el jueves ya está lleno: ${count(6)}.`),
      review: tx(`Thanks for coming in to ${B} today! Would you leave a quick review? Honest feedback really helps.`, `¡Gracias por venir hoy a ${B}! ¿Nos dejas una reseña rápida? Tu opinión sincera ayuda mucho.`),
    },
  };
  const s = byShape[a.shape];

  return [
    ...opener,
    { time: '7:58 AM', who: 'in', tag: inTag, text: s.ask },
    { time: '7:59 AM', who: 'jack', text: s.reply, sign },
    { time: '11:40 AM', who: 'event', text: s.event },
    { time: '2:15 PM', who: 'note', tag: noteTag, text: s.note },
    {
      time: '4:30 PM',
      who: 'note',
      tag: noteTag,
      text: tx(`${N}, 2 more people asked about your ${sells}. I answered both.`, `${N}, 2 personas más preguntaron por ${sells}. Ya les contesté.`),
    },
    { time: '6:05 PM', who: 'jack', text: s.review, sign },
  ];
}
