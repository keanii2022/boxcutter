// Demo data for the calls tool. Invented people for the invented demo business; public repo, nothing real.
import { shortBusiness, wordsFor } from '../trades';
import type { MissedCall, PortalUser } from '../types';
import { tr } from '../lang';

const hoursAgo = (n: number) => new Date(Date.now() - n * 3_600_000).toISOString();

export const demoMissedCalls = (): MissedCall[] => [
  { id: 'mc1', from: 'Lena Brooks', number: '(415) 555-0137', at: hoursAgo(1.5), textedBack: false, note: tr('No voicemail, called twice in a row', 'Sin buzón de voz, llamó dos veces seguidas') },
  { id: 'mc2', from: tr('Unknown caller', 'Número desconocido'), number: '(415) 555-0182', at: hoursAgo(5), textedBack: false, note: tr('Voicemail: asked if you groom cats', 'Buzón de voz: preguntó si también bañas gatos') },
  { id: 'mc3', from: 'Raj Patel', number: '(415) 555-0146', at: hoursAgo(26), textedBack: true, note: tr('Wanted to move Saturday to Sunday', 'Quería pasar la cita del sábado al domingo') },
];

/** The text-back Jack lines up for a missed call. It waits for the owner's Send. */
export function textBackFor(call: MissedCall, user: PortalUser | null): string {
  const from = user?.business ? tr(` from ${shortBusiness(user.business)}`, ` de ${shortBusiness(user.business)}`) : '';
  const hello = user?.firstName
    ? tr(`Hi, this is ${user.firstName}${from}. Sorry I missed you`, `Hola, soy ${user.firstName}${from}. Perdón que no te contesté`)
    : tr('Hi, sorry I missed you', 'Hola, perdón que no te contesté');
  const ask = /\b(cats?|gatos?)\b/i.test(call.note ?? '')
    ? tr('Yes, I groom cats too. Want me to find you a time?', 'Sí, también baño gatos. ¿Te busco un horario?')
    : tr('What can I help with?', '¿En qué te puedo ayudar?');
  return tr(`${hello}, I’m ${wordsFor(user).busy} right now. ${ask}`, `${hello}, ahora estoy ${wordsFor(user).busy}. ${ask}`);
}
