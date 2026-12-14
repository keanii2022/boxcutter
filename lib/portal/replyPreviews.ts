// The card-shelf look for the reply helper: each shelf's stamp color, and the short line on the front of each card
// so an owner can tell which card fits before opening it.
// No imports on purpose: node --test runs this file directly.

export type ShelfId = 'money' | 'schedule' | 'upset' | 'thanks' | 'no' | 'winback';

/** Stamp colors, the same ones baked into each shelf render (concepts/card-shelf/SPEC.md). */
export const SHELF_STAMP: Record<ShelfId, string> = {
  money: '#0a7c55',
  schedule: '#1f4fd1',
  upset: '#5b3cc4',
  thanks: '#b07a12',
  no: '#b4233c',
  winback: '#c4410c',
};

export const shelfImage = (id: ShelfId) => `/tools/shelves/${id}.webp`;

/** What the card's message does, in English then Spanish. Keyed by situation id in lib/portal/replies.ts. */
export const CARD_PREVIEWS: Record<string, [string, string]> = {
  // Money
  'unpaid': ['A friendly nudge to pay', 'Un recordatorio amable de pago'],
  'second-notice': ['A clear second notice', 'Un segundo aviso claro'],
  'discount': ['Hold your price, kindly', 'Mantén tu precio con amabilidad'],
  'deposit': ['Ask for the deposit up front', 'Pide el depósito por adelantado'],
  'declined': ['Ask them to try again', 'Pídeles que lo intenten de nuevo'],
  'payment-plan': ['Offer to split the payments', 'Ofrece dividir los pagos'],
  'refund': ['Handle a refund calmly', 'Maneja un reembolso con calma'],
  // Scheduling
  'reminder': ['Make sure they remember', 'Para que no se les olvide'],
  'running-late': ['Give them a heads-up', 'Avísales a tiempo'],
  'reschedule': ['Move it and say sorry', 'Cámbialo y discúlpate'],
  'no-show': ['Check in without blame', 'Pregunta sin culpar'],
  'late-cancel': ['Explain your cancel policy', 'Explica tu regla de cancelación'],
  'booked-up': ['Offer your next opening', 'Ofrece tu próximo espacio libre'],
  // Upset
  'unhappy': ['Listen first, then fix it', 'Escucha primero y luego arréglalo'],
  'my-mistake': ['Own the mix-up', 'Reconoce el error'],
  'my-mistake-work': ['Own it and make it right', 'Reconócelo y corrígelo'],
  'bill-shock': ['Walk them through the bill', 'Explícales la cuenta'],
  'took-long': ['Say sorry for the wait', 'Discúlpate por la espera'],
  'rude': ['Stay calm and set a line', 'Mantén la calma y pon un límite'],
  // Reviews and thanks
  'ask-review': ['Ask for a quick review', 'Pide una reseña rápida'],
  'good-review': ['Thank them for the kind words', 'Agradece sus buenas palabras'],
  'bad-review': ['Answer a bad review well', 'Responde bien a una mala reseña'],
  'referral': ['Thank them for sending a friend', 'Agradece que te recomendaran'],
  'tip': ['A warm thank-you for the tip', 'Un gracias sincero por la propina'],
  'first-timer': ['Make their first visit count', 'Que su primera visita cuente'],
  // Saying no or changing prices
  'price-up': ['Share a new price kindly', 'Comparte un precio nuevo con amabilidad'],
  'not-a-fit': ['Turn down the job nicely', 'Rechaza el trabajo con amabilidad'],
  'too-busy': ['Say you’re full for now', 'Di que ahora no tienes espacio'],
  'extra-work': ['Price the extra work', 'Cobra el trabajo extra'],
  'policy': ['Announce a new cancel policy', 'Anuncia una nueva regla de cancelación'],
  'after-hours': ['Set your hours, kindly', 'Pon tu horario con amabilidad'],
  'part-ways': ['End things on good terms', 'Termina en buenos términos'],
  // Winning them back
  'miss-you': ['Say you’d love to see them again', 'Diles que te encantaría verlos de nuevo'],
  'quote-quiet': ['Follow up on your quote', 'Da seguimiento a tu cotización'],
  'went-quiet': ['A gentle nudge to reply', 'Un empujoncito para que respondan'],
  'opening': ['Offer the spot to people you know', 'Ofrece el espacio a quien ya conoces'],
  'went-elsewhere': ['Leave the door open', 'Deja la puerta abierta'],
};

export const cardPreview = (situationId: string, lang: 'en' | 'es') => CARD_PREVIEWS[situationId]?.[lang === 'es' ? 1 : 0] ?? '';
