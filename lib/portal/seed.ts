// Invented demo business so the portal can be tapped through before real accounts exist.
// Public repo: nothing here is a real person or company.
import { getLang, tr, type Lang } from './lang';
import type { Freedom, Onboarding, PortalState } from './types';
import { demoDesk, emptyDesk } from './desk';
import { accountInfo } from './catalog';

const today = (h: number, m: number) => {
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

export const FRESH_ONBOARDING: Onboarding = {
  step: 0,
  tasks: [],
  accounts: [],
  cycle: 'monthly',
  morningAt: '08:00',
  done: false,
};

// Saved freedoms keep the words of the language they were saved in; screens show freedomWords() so they follow the switch.
export function freedoms(lang: Lang = getLang()): Freedom[] {
  const t = (en: string, es: string) => (lang === 'es' ? es : en);
  return [
    { id: 'reply-faq', label: t('Answer the everyday questions', 'Contestar las preguntas de siempre'), detail: t('Hours, prices, where you are. He replies on his own and tells you after.', 'Horarios, precios, dónde estás. Responde por su cuenta y te avisa después.'), level: 2, on: false },
    { id: 'confirm-appts', label: t('Confirm and remind appointments', 'Confirmar y recordar citas'), detail: t('Day-before reminders and “see you tomorrow” texts go out without asking.', 'Los recordatorios del día antes y los textos de “nos vemos mañana” salen sin preguntar.'), level: 2, on: false },
    { id: 'review-asks', label: t('Ask for reviews', 'Pedir reseñas'), detail: t('After a finished job, he sends the review ask himself.', 'Al terminar un trabajo, él mismo pide la reseña.'), level: 2, on: false },
    { id: 'follow-ups', label: t('Follow up on open quotes', 'Dar seguimiento a cotizaciones abiertas'), detail: t('One friendly check-in after 3 days, sent on his own.', 'Un mensaje amable a los 3 días, enviado por su cuenta.'), level: 3, on: false },
    { id: 'post-social', label: t('Post to social', 'Publicar en redes'), detail: t('Posts go up on the schedule you set, no tap needed.', 'Las publicaciones salen en el horario que pongas, sin tocar nada.'), level: 3, on: false },
  ];
}

/** A saved freedom's words in the current language, looked up by id; unknown ids keep their saved words. */
export function freedomWords(freedom: Freedom, lang: Lang = getLang()): { label: string; detail: string } {
  return freedoms(lang).find((f) => f.id === freedom.id) ?? freedom;
}

/** The sample business's email; only this owner sees Reset demo. */
export const DEMO_EMAIL = 'sam@brightpaws.example';

export function demoState(): PortalState {
  return {
    version: 1,
    user: { firstName: 'Sam', business: 'Bright Paws Mobile Grooming', email: DEMO_EMAIL, trade: 'groomer', founding: 1 },
    demo: true,
    invite: null,
    onboarding: {
      ...FRESH_ONBOARDING,
      step: 6,
      goal: 'money',
      tasks: ['find-customers', 'follow-ups', 'reviews', 'missed-calls', 'scheduling'],
      accounts: ['gmail', 'google-calendar', 'square', 'instagram'],
      callsPerDay: 'none',
      cycle: 'yearly',
      morningAt: '07:30',
      signedName: 'Sam Rivera',
      signedAt: daysAgo(9),
      done: true,
    },
    plan: { id: 'jack', cycle: 'yearly', since: daysAgo(9) },
    paused: false,
    drafts: [
      {
        id: 'd1', kind: 'follow-up', to: 'Maria Lopez', channel: 'gmail', subject: tr('Biscuit’s next groom', 'El próximo arreglo de Biscuit'),
        body: tr('Hi Maria! It’s been about six weeks since Biscuit’s last groom. I have Thursday at 10am or Saturday at 2pm open on your street. Want me to hold one?', '¡Hola Maria! Ya van como seis semanas desde el último arreglo de Biscuit. Tengo el jueves a las 10am o el sábado a las 2pm libres en tu calle. ¿Te aparto uno?'),
        why: tr('Biscuit is usually booked every 6 weeks and nothing is on the calendar yet.', 'Biscuit suele venir cada 6 semanas y todavía no hay nada en el calendario.'),
        createdAt: today(7, 31), status: 'waiting',
      },
      {
        id: 'd2', kind: 'review-reply', to: tr('Your Google listing', 'Tu ficha de Google'), channel: 'google-business',
        body: tr('Thank you, Dev! Pepper was a star. See you both next month.', '¡Gracias, Dev! Pepper se portó como estrella. Nos vemos el próximo mes.'),
        why: tr('A new 5-star review came in last night.', 'Anoche llegó una reseña nueva de 5 estrellas.'),
        createdAt: today(7, 34), status: 'waiting',
      },
      {
        id: 'd3', kind: 'email', to: 'Hayes Valley Dog Walkers', channel: 'gmail', subject: tr('Grooming for your pups', 'Arreglos para tus perritos'),
        body: tr('Hi there, I run a mobile grooming van that comes to the curb. Your walkers’ clients might like a groom without the drive. Happy to offer them 10% off their first visit. Worth a chat?', 'Hola, tengo una van de estética canina que llega hasta la puerta. A los clientes de tus paseadores les podría gustar un arreglo sin manejar. Con gusto les doy 10% menos en su primera visita. ¿Platicamos?'),
        why: tr('Dog walkers nearby send a lot of repeat customers. This is a new contact, so it needs your OK.', 'Los paseadores de perros cercanos mandan muchos clientes fijos. Es un contacto nuevo, así que necesita tu OK.'),
        createdAt: today(7, 40), status: 'waiting', cold: true,
      },
    ],
    activity: [
      { id: 'a1', at: today(7, 30), kind: 'system', text: tr('Morning check-in sent: 3 drafts ready for you', 'Resumen de la mañana enviado: 3 borradores listos para ti') },
      { id: 'a2', at: today(7, 12), kind: 'found', text: tr('Found 6 dog walkers and daycares within 2 miles', 'Encontró 6 paseadores y guarderías de perros a menos de 2 millas') },
      { id: 'a3', at: today(6, 55), kind: 'replied', text: tr('Answered a text asking about your prices', 'Contestó un texto que preguntaba por tus precios') },
      { id: 'a4', at: today(6, 40), kind: 'booked', text: tr('Confirmed tomorrow’s 9am with Lena (Mochi)', 'Confirmó la cita de mañana a las 9am con Lena (Mochi)') },
      { id: 'a5', at: today(6, 2), kind: 'drafted', text: tr('Drafted this week’s Instagram post', 'Escribió el borrador de la publicación de Instagram de esta semana') },
    ],
    chat: [
      { id: 'c1', from: 'jack', text: tr('Morning, Sam. Three things need you today. The dog walker email is the big one: they could send you steady work.', 'Buenos días, Sam. Hoy hay tres cosas que te necesitan. El correo a los paseadores es lo más importante: te podrían mandar trabajo fijo.'), at: today(7, 30) },
    ],
    connections: [
      { account: 'gmail', status: 'connected', scopes: accountInfo('gmail').scopes, at: daysAgo(8) },
      { account: 'google-calendar', status: 'connected', scopes: accountInfo('google-calendar').scopes, at: daysAgo(8) },
      { account: 'square', status: 'todo', scopes: [] },
      { account: 'instagram', status: 'todo', scopes: [] },
    ],
    level: 1,
    freedoms: freedoms(),
    requests: [],
    history: [
      { id: 'h1', at: daysAgo(9), who: 'you', text: tr('Signed the agreement', 'Firmó el acuerdo') },
      { id: 'h2', at: daysAgo(8), who: 'you', text: tr('Connected Gmail and Google Calendar', 'Conectó Gmail y Google Calendar') },
      { id: 'h3', at: daysAgo(7), who: 'Keani', text: tr('Turned Jack on at Level 1: he asks before anything goes out', 'Activó a Jack en el Nivel 1: pregunta antes de que salga cualquier cosa') },
    ],
    checklist: [
      { id: 't1', title: tr('Connect Square', 'Conecta Square'), detail: tr('So Jack can see your bookings and remind no-shows.', 'Para que Jack vea tus citas y le recuerde a quien suele faltar.'), from: 'Keani', done: false, href: '/portal/connect' },
      { id: 't2', title: tr('Approve your morning time', 'Aprueba tu hora de la mañana'), detail: tr('Jack checks in at 7:30am. Change it anytime.', 'Jack te manda el resumen a las 7:30am. Cámbialo cuando quieras.'), from: 'Keani', done: false, href: '/portal/account' },
    ],
    support: [],
    desk: demoDesk(),
  };
}

/** A brand-new client right after sign-in: none of the demo business's drafts, history or connections. */
export function freshClient(email: string): PortalState {
  return {
    ...demoState(),
    demo: undefined,
    user: { firstName: '', business: '', email },
    invite: null,
    onboarding: { ...FRESH_ONBOARDING },
    plan: null,
    paused: false,
    drafts: [],
    activity: [],
    chat: [],
    connections: [],
    level: 1,
    freedoms: freedoms(),
    requests: [],
    history: [],
    checklist: [],
    support: [],
    desk: emptyDesk(),
  };
}

/** Someone who hasn't signed in on this phone: no business, sent to sign-in. The sample opens only from ?demo. */
export function signedOutState(): PortalState {
  return { ...freshClient(''), user: null, signedOut: true };
}
