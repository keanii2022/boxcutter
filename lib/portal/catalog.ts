import { getLang, type Lang } from './lang';
import type { AccountId, Goal, IconName, TaskId } from './types';

export interface TaskInfo {
  id: TaskId;
  label: string;
  line: string;
  icon: IconName;
  /** Which answer to "More money or more time?" puts it first. */
  goal: Goal;
}

// Built from the site's carousel and Jack's jobs (prototype/alley/jack/facts.js JOBS).
export function tasks(lang: Lang = getLang()): TaskInfo[] {
  const t = (en: string, es: string) => (lang === 'es' ? es : en);
  return [
    { id: 'find-customers', label: t('Find customers', 'Buscar clientes'), line: t('I go looking for people nearby who need what you do', 'Busco gente cerca que necesita lo que haces'), icon: 'users', goal: 'money' },
    { id: 'follow-ups', label: t('Follow-ups', 'Seguimientos'), line: t('Checks back on quotes so work doesn’t go quiet', 'Da seguimiento a tus cotizaciones para que no se enfríen'), icon: 'repeat', goal: 'money' },
    { id: 'reviews', label: t('Reviews', 'Reseñas'), line: t('Asks happy customers for a review', 'Pide reseñas a los clientes contentos'), icon: 'star', goal: 'money' },
    { id: 'write-posts', label: t('Posts', 'Publicaciones'), line: t('Writes your posts in your voice', 'Escribe tus publicaciones con tu estilo'), icon: 'pen', goal: 'money' },
    { id: 'leads', label: t('Reply fast', 'Responder rápido'), line: t('When someone reaches out, they hear back in minutes', 'Cuando alguien escribe, le responden en minutos'), icon: 'trendUp', goal: 'money' },
    { id: 'market', label: t('Know my market', 'Conocer mi mercado'), line: t('Who your competitors are and what they charge', 'Quién es tu competencia y cuánto cobra'), icon: 'search', goal: 'money' },
    { id: 'google-listing', label: t('Google listing', 'Ficha de Google'), line: t('Keeps your hours, photos and replies fresh', 'Mantiene al día tus horarios, fotos y respuestas'), icon: 'map', goal: 'money' },
    { id: 'quotes', label: t('Quotes', 'Cotizaciones'), line: t('Turns a request into a clean quote', 'Convierte un pedido en una cotización clara'), icon: 'receipt', goal: 'money' },
    { id: 'newsletter', label: t('Newsletter', 'Boletín'), line: t('A short monthly note to past customers', 'Una nota corta cada mes a clientes anteriores'), icon: 'megaphone', goal: 'money' },
    { id: 'missed-calls', label: t('Missed calls', 'Llamadas perdidas'), line: t('Texts back anyone you couldn’t pick up for', 'Le escribe a quien no pudiste contestar'), icon: 'phone', goal: 'time' },
    { id: 'scheduling', label: t('Scheduling', 'Agenda'), line: t('Books, moves and confirms appointments', 'Agenda, mueve y confirma citas'), icon: 'calendar', goal: 'time' },
    { id: 'answer-messages', label: t('Texts & email', 'Textos y correo'), line: t('Answers the everyday questions for you', 'Contesta las preguntas de todos los días por ti'), icon: 'message', goal: 'time' },
    { id: 'social-dms', label: t('DMs', 'Mensajes directos'), line: t('Replies on Instagram and Facebook', 'Responde en Instagram y Facebook'), icon: 'instagram', goal: 'time' },
    { id: 'invoices', label: t('Invoices', 'Facturas'), line: t('Sends them and nudges the late ones', 'Las envía y le recuerda a quien va tarde'), icon: 'dollar', goal: 'time' },
    { id: 'no-shows', label: t('No-shows', 'Faltas'), line: t('Reminders the day before, rebooks the misses', 'Recordatorios el día antes, reagenda a quien faltó'), icon: 'clock', goal: 'time' },
    { id: 'spanish', label: t('Spanish', 'Español'), line: t('Answers Spanish speakers in Spanish', 'Contesta en español a quien habla español'), icon: 'globe', goal: 'time' },
  ];
}

export interface AccountInfo {
  id: AccountId;
  label: string;
  icon: IconName;
  /** How it connects: the company's own sign-in, or a workaround (forwarding, export). */
  connect: 'oauth' | 'forwarding' | 'export';
  /** What Jack asks for on the company's own page, in plain words. */
  scopes: string[];
}

export function accounts(lang: Lang = getLang()): AccountInfo[] {
  const t = (en: string, es: string) => (lang === 'es' ? es : en);
  return [
    { id: 'gmail', label: 'Gmail', icon: 'mail', connect: 'oauth', scopes: [t('Read new email', 'Leer correos nuevos'), t('Save drafts for you to send', 'Guardar borradores para que tú los envíes')] },
    { id: 'outlook', label: 'Outlook', icon: 'inbox', connect: 'oauth', scopes: [t('Read new email', 'Leer correos nuevos'), t('Save drafts for you to send', 'Guardar borradores para que tú los envíes')] },
    { id: 'google-calendar', label: 'Google Calendar', icon: 'calendar', connect: 'oauth', scopes: [t('See your free time', 'Ver tus horas libres'), t('Add appointments you approve', 'Agregar las citas que apruebes')] },
    { id: 'iphone-texts', label: t('iPhone texts', 'Textos del iPhone'), icon: 'message', connect: 'forwarding', scopes: [t('A business number that forwards to Jack', 'Un número de negocio que le reenvía a Jack')] },
    { id: 'square', label: 'Square', icon: 'store', connect: 'oauth', scopes: [t('See appointments and customers', 'Ver citas y clientes'), t('Send invoice reminders', 'Enviar recordatorios de facturas')] },
    { id: 'quickbooks', label: 'QuickBooks', icon: 'book', connect: 'oauth', scopes: [t('See invoices', 'Ver facturas'), t('Draft reminders', 'Escribir borradores de recordatorios')] },
    { id: 'spreadsheet', label: t('A spreadsheet', 'Una hoja de cálculo'), icon: 'grid', connect: 'export', scopes: [t('Read the sheet you share', 'Leer la hoja que compartas')] },
    { id: 'instagram', label: 'Instagram', icon: 'instagram', connect: 'oauth', scopes: [t('Read DMs', 'Leer mensajes directos'), t('Draft replies and posts', 'Escribir borradores de respuestas y publicaciones')] },
    { id: 'facebook', label: 'Facebook', icon: 'users', connect: 'oauth', scopes: [t('Read page messages', 'Leer los mensajes de tu página'), t('Draft replies and posts', 'Escribir borradores de respuestas y publicaciones')] },
    { id: 'google-business', label: t('Google listing', 'Ficha de Google'), icon: 'map', connect: 'oauth', scopes: [t('Read reviews', 'Leer reseñas'), t('Draft review replies', 'Escribir borradores de respuestas a reseñas')] },
    { id: 'stripe', label: 'Stripe', icon: 'card', connect: 'oauth', scopes: [t('See payments', 'Ver pagos'), t('Draft invoice reminders', 'Escribir borradores de recordatorios de facturas')] },
    { id: 'shopify', label: 'Shopify', icon: 'store', connect: 'oauth', scopes: [t('See orders', 'Ver pedidos'), t('Draft customer replies', 'Escribir borradores de respuestas a clientes')] },
    { id: 'yelp', label: 'Yelp', icon: 'star', connect: 'export', scopes: [t('Review alerts by email', 'Avisos de reseñas por correo')] },
    { id: 'website', label: t('My website', 'Mi sitio web'), icon: 'globe', connect: 'forwarding', scopes: [t('Contact form emails forward to Jack', 'Los correos del formulario de contacto le llegan a Jack')] },
  ];
}

export const taskInfo = (id: TaskId) => tasks().find((t) => t.id === id)!;
export const taskLabel = (id: TaskId, lang: Lang) => tasks(lang).find((t) => t.id === id)!.label;
export const accountInfo = (id: AccountId) => accounts().find((a) => a.id === id)!;
/** An account's name in a given language, for lines saved in both (history). */
export const accountLabel = (id: AccountId, lang: Lang) => accounts(lang).find((a) => a.id === id)!.label;

/** A scope saved on a connection, in the current language. Saved scopes are catalog lines in the language they were connected in. */
export function scopeText(scope: string): string {
  const lang = getLang();
  const from = accounts(lang === 'es' ? 'en' : 'es');
  const to = accounts(lang);
  for (let a = 0; a < from.length; a++) {
    const k = from[a].scopes.indexOf(scope);
    if (k >= 0) return to[a].scopes[k];
  }
  return scope;
}

/** Tasks sorted so the ones matching their goal come first. */
export function tasksFor(goal?: Goal): TaskInfo[] {
  if (!goal) return tasks();
  const all = tasks();
  return [...all.filter((t) => t.goal === goal), ...all.filter((t) => t.goal !== goal)];
}
