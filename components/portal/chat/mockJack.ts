// Jack's scripted stand-in until the real chat is wired to the portal (no API calls in this version).
// It reads the portal state and answers in his voice: short, warm, plain, "I".
import { newId, nowIso } from '@/lib/portal/store';
import { cyclePrice, money, planPrice } from '@/lib/portal/pricing';
import { wordsFor } from '@/lib/portal/trades';
import type { Draft, DraftKind, PortalState } from '@/lib/portal/types';
import { getLang, tr, txt, type Lang } from '@/lib/portal/lang';

/** What Jack just offered, so the next tap or "yes" knows what it's agreeing to. */
export type Pending =
  | { kind: 'add-post'; body: string; channel: 'instagram' | 'facebook' }
  | { kind: 'write-post' }
  | { kind: 'rundown' }
  | { kind: 'ask-keani' }
  | { kind: 'pause' }
  | { kind: 'resume' }
  | null;

export type Effect =
  | { kind: 'add-draft'; draft: Draft }
  | { kind: 'set-paused'; paused: boolean };

export interface JackReply {
  text: string;
  pending: Pending;
  effect?: Effect;
}

export const DAILY_LIMIT = 40;

export function chips(lang: Lang = getLang()) {
  const t = (en: string, es: string) => (lang === 'es' ? es : en);
  return {
    waiting: t('What’s waiting for me?', '¿Qué tengo pendiente?'),
    week: t('How did this week go?', '¿Cómo fue esta semana?'),
    post: t('Write a post for this week', 'Escribe una publicación para esta semana'),
    pause: t('Pause everything', 'Pausa todo'),
    resume: t('Resume', 'Reanudar'),
    addPost: t('Add to Needs you', 'Agrégala a Te necesita'),
    notNow: t('Not now', 'Ahora no'),
    yesPause: t('Yes, pause', 'Sí, pausa'),
    yesResume: t('Yes, resume', 'Sí, reanuda'),
    never: t('Never mind', 'Olvídalo'),
    showMe: t('Yes, show me', 'Sí, muéstrame'),
    askKeani: t('Yes, ask Keani', 'Sí, pregúntale a Keani'),
    writeOne: t('Yes, write one', 'Sí, escribe una'),
  };
}

export function quickReplies(state: PortalState, pending: Pending): string[] {
  const CHIP = chips();
  if (pending?.kind === 'add-post') return [CHIP.addPost, CHIP.notNow];
  if (pending?.kind === 'pause') return [CHIP.yesPause, CHIP.never];
  if (pending?.kind === 'resume') return [CHIP.yesResume, CHIP.never];
  if (pending?.kind === 'rundown') return [CHIP.showMe, CHIP.notNow];
  if (pending?.kind === 'ask-keani') return [CHIP.askKeani, CHIP.notNow];
  if (pending?.kind === 'write-post') return [CHIP.writeOne, CHIP.notNow];
  const waiting = state.drafts.some((d) => d.status === 'waiting');
  return [
    state.paused ? CHIP.resume : waiting ? CHIP.waiting : CHIP.week,
    waiting ? CHIP.week : CHIP.post,
    waiting ? CHIP.post : CHIP.waiting,
    state.paused ? CHIP.waiting : CHIP.pause,
  ].filter((chip, i, all) => all.indexOf(chip) === i);
}

const kindNames = (): Record<DraftKind, [string, string]> => ({
  email: [tr('email', 'correo'), tr('emails', 'correos')],
  text: [tr('text', 'texto'), tr('texts', 'textos')],
  post: [tr('post', 'publicación'), tr('posts', 'publicaciones')],
  'review-reply': [tr('review reply', 'respuesta a reseña'), tr('review replies', 'respuestas a reseñas')],
  'follow-up': [tr('follow-up', 'seguimiento'), tr('follow-ups', 'seguimientos')],
  dm: [tr('DM', 'mensaje directo'), tr('DMs', 'mensajes directos')],
});

const YES = /^(yes|yeah|yep|yup|sure|ok(ay)?|do it|please|go ahead|sounds good|add it|post it|send it|yes,? pause|yes,? resume|add to needs you|sí|si|claro|dale|va|órale|hazlo|por favor)(?![\p{L}\p{N}_])/iu;
const NO = /^(no|nope|nah|never ?mind|not now|cancel|skip|don'?t|ahora no|olvídalo|cancela|nel)(?![\p{L}\p{N}_])/iu;

const has = (text: string, pattern: RegExp) => pattern.test(text);
const lowerYour = (to: string) => to.replace(/^Your /, 'your ').replace(/^Tu /, 'tu ');

function list(items: string[]) {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')}${tr(' and ', ' y ')}${items[items.length - 1]}`;
}

function plural(n: number, [one, many]: [string, string]) {
  return `${n} ${n === 1 ? one : many}`;
}

function waitingReply(state: PortalState): JackReply {
  const waiting = state.drafts.filter((d) => d.status === 'waiting');
  if (waiting.length === 0) return { text: tr('Nothing’s waiting on you right now. I’ll ping you the moment something needs a look.', 'No tienes nada pendiente ahorita. Te aviso en cuanto algo necesite que lo veas.'), pending: null };
  const counts = new Map<DraftKind, number>();
  waiting.forEach((d) => counts.set(d.kind, (counts.get(d.kind) ?? 0) + 1));
  const names = kindNames();
  const kinds = list([...counts].map(([kind, n]) => plural(n, names[kind])));
  const people = list(waiting.slice(0, 3).map((d) => lowerYour(d.to)));
  const cold = waiting.find((d) => d.cold);
  const nudge = cold ? tr(` The one to ${cold.to} is a new contact, so it can’t go without you.`, ` El de ${cold.to} es un contacto nuevo, así que no puede salir sin ti.`) : '';
  return {
    text: tr(
      `${waiting.length} ${waiting.length === 1 ? 'thing is' : 'things are'} waiting: ${kinds}. They’re for ${people}.${nudge} They’re all in Needs you on Home.`,
      `${waiting.length === 1 ? 'Hay 1 cosa pendiente' : `Hay ${waiting.length} cosas pendientes`}: ${kinds}. Son para ${people}.${nudge} Todo está en Te necesita, en Inicio.`,
    ),
    pending: null,
  };
}

function todayReply(state: PortalState): JackReply {
  const today = new Date().toDateString();
  const done = state.activity.filter((a) => new Date(a.at).toDateString() === today && a.kind !== 'system' && a.kind !== 'paused');
  if (done.length === 0) {
    const watching = state.connections.some((c) => c.status === 'connected');
    return {
      text: watching
        ? tr('Quiet day so far. I’m keeping an eye on your inbox and texts.', 'Día tranquilo hasta ahora. Estoy pendiente de tu bandeja de entrada y tus textos.')
        : tr('Quiet day so far. Once you connect your inbox and texts, I’ll start working through them.', 'Día tranquilo hasta ahora. En cuanto conectes tu bandeja de entrada y tus textos, empiezo a trabajarlos.'),
      pending: null,
    };
  }
  const lines = done.slice(0, 3).map((a) => txt(a.text).charAt(0).toLowerCase() + txt(a.text).slice(1));
  return {
    text: tr(
      `Today I ${list(lines)}.${done.length > 3 ? ` Plus ${done.length - 3} more on Home.` : ''}`,
      `Hoy: ${list(lines)}.${done.length > 3 ? ` Y ${done.length - 3} más en Inicio.` : ''}`,
    ),
    pending: null,
  };
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const DONE_KINDS = new Set(['found', 'booked', 'replied', 'drafted', 'sent']);

function thisWeek(state: PortalState) {
  const weekAgo = Date.now() - 7 * 86_400_000;
  return state.activity.filter((a) => new Date(a.at).getTime() > weekAgo);
}

function weekReply(state: PortalState): JackReply {
  const week = thisWeek(state);
  const count = (kind: string) => week.filter((a) => a.kind === kind).length;
  // Every send (okayed draft, rebook text, review ask) already logs a 'sent' activity, so drafts aren't counted again.
  const sent = count('sent');
  const parts = [
    count('found') && tr('found new people to reach', 'encontré gente nueva a quien escribirle'),
    count('booked') && tr(`confirmed ${plural(count('booked'), ['appointment', 'appointments'])}`, `confirmé ${plural(count('booked'), ['cita', 'citas'])}`),
    count('replied') && tr(`answered ${plural(count('replied'), ['message', 'messages'])}`, `respondí ${plural(count('replied'), ['mensaje', 'mensajes'])}`),
    count('drafted') && tr(`drafted ${plural(count('drafted'), ['thing', 'things'])} for you`, `te preparé ${plural(count('drafted'), ['borrador', 'borradores'])}`),
    sent && tr(`sent ${plural(sent, ['thing', 'things'])} you okayed`, `envié ${plural(sent, ['cosa', 'cosas'])} que aprobaste`),
  ].filter(Boolean) as string[];
  if (parts.length === 0) return { text: tr('Still early in the week. Give me a few days and I’ll have a proper rundown.', 'Apenas empieza la semana. Dame unos días y te doy un buen resumen.'), pending: null };
  const cold = state.drafts.find((d) => d.status === 'waiting' && d.cold);
  const next = cold ? tr(` The note to ${cold.to} is the one I’d push on next.`, ` El mensaje a ${cold.to} es el que yo movería después.`) : '';
  return { text: tr(`Good week. I ${list(parts)}.${next}`, `Buena semana. ${capitalize(list(parts))}.${next}`), pending: null };
}

/** The actual items behind the weekly rundown, for "what was done?" follow-ups. */
function detailReply(state: PortalState): JackReply {
  const done = thisWeek(state).filter((a) => DONE_KINDS.has(a.kind));
  if (done.length === 0) return { text: tr('Nothing logged this week yet. Once I start sending and booking, every item shows up here and on Home.', 'Todavía no hay nada registrado esta semana. En cuanto empiece a enviar y agendar, cada cosa aparece aquí y en Inicio.'), pending: null };
  const shown = done.slice(0, 5).map((a) => `• ${txt(a.text).replace(/\.$/, '')}`);
  const more = done.length > shown.length
    ? tr(`\n\nPlus ${done.length - shown.length} more on Home, newest first.`, `\n\nY ${done.length - shown.length} más en Inicio, lo más nuevo primero.`)
    : tr('\n\nThe full list is on Home, newest first.', '\n\nLa lista completa está en Inicio, lo más nuevo primero.');
  return { text: tr(`Here’s what I did this week:\n\n${shown.join('\n')}${more}`, `Esto hice esta semana:\n\n${shown.join('\n')}${more}`), pending: null };
}

function postReply(state: PortalState, channel: 'instagram' | 'facebook' = 'instagram'): JackReply {
  const posts = wordsFor(state.user).chatPosts;
  const body = posts[state.chat.length % posts.length];
  const pausedNote = state.paused ? tr(' I’m paused, so nothing goes out until you resume.', ' Estoy en pausa, así que nada sale hasta que me reanudes.') : '';
  const where = channel === 'facebook' ? 'Facebook' : 'Instagram';
  return {
    text: tr(
      `Here’s one for ${where}:\n\n“${body}”\n\nWant me to put it in Needs you so you can okay it?${pausedNote}`,
      `Aquí va una para ${where}:\n\n“${body}”\n\n¿La pongo en Te necesita para que le des tu OK?${pausedNote}`,
    ),
    pending: { kind: 'add-post', body, channel },
  };
}

/** "Did you post it?" checks the latest post instead of writing a new one. */
function postStatusReply(state: PortalState): JackReply {
  const post = state.drafts.find((d) => d.kind === 'post' && d.status !== 'skipped');
  if (post?.status === 'waiting') return { text: tr('Not yet. It’s in Needs you on Home. Tap OK there and it goes out.', 'Todavía no. Está en Te necesita, en Inicio. Toca OK ahí y sale.'), pending: null };
  if (post?.status === 'approved') {
    return {
      text: state.paused
        ? tr('You okayed it, but I’m paused, so it goes out when you resume.', 'Le diste tu OK, pero estoy en pausa, así que sale cuando me reanudes.')
        : tr('Yes, it went out after you okayed it.', 'Sí, salió después de que le diste tu OK.'),
      pending: null,
    };
  }
  return { text: tr('Nothing’s waiting to post. Want me to write one?', 'No hay ninguna publicación pendiente. ¿Quieres que escriba una?'), pending: { kind: 'write-post' } };
}

/** Appointments Jack confirmed, for "did Lena confirm?" or "what's on my schedule?". */
function bookedReply(state: PortalState): JackReply {
  const booked = state.activity.filter((a) => a.kind === 'booked').slice(0, 3);
  if (booked.length === 0) return { text: tr('Nothing booked through me yet. Your calendar is still the source of truth; I confirm new ones as they come in.', 'Todavía no he agendado nada. Tu calendario sigue mandando; yo confirmo las citas nuevas conforme llegan.'), pending: null };
  const lines = booked.map((a) => `• ${txt(a.text).replace(/\.$/, '')}`).join('\n');
  return { text: tr(`Here’s what I’ve confirmed:\n\n${lines}\n\nYour calendar has the full day.`, `Esto es lo que he confirmado:\n\n${lines}\n\nTu calendario tiene el día completo.`), pending: null };
}

/** "Send it" from chat: sending only happens from Needs you, so say where. */
function sendItReply(state: PortalState): JackReply {
  if (state.drafts.some((d) => d.status === 'waiting')) return { text: tr('Tap OK on it in Needs you on Home and it goes out. I don’t send from chat, so nothing slips out by accident.', 'Toca OK en Te necesita, en Inicio, y sale. No envío nada desde el chat, así nada se va por accidente.'), pending: null };
  return postStatusReply(state);
}

/** "Why?" / "Who?" after hearing what's waiting. */
function whoReply(state: PortalState): JackReply {
  const waiting = state.drafts.filter((d) => d.status === 'waiting');
  const cold = waiting.find((d) => d.cold);
  if (cold) return { text: tr(`The note to ${cold.to} is to someone new, so it can’t go out until you OK it. It’s in Needs you on Home with my reason on it.`, `El mensaje a ${cold.to} es para alguien nuevo, así que no sale hasta que des tu OK. Está en Te necesita, en Inicio, con mi razón.`), pending: null };
  if (waiting.length) {
    const people = list(waiting.slice(0, 3).map((d) => lowerYour(d.to)));
    return { text: tr(`They’re for ${people}. Each card in Needs you says why I wrote it.`, `Son para ${people}. Cada tarjeta en Te necesita dice por qué la escribí.`), pending: null };
  }
  return help();
}

function nextReply(state: PortalState): JackReply {
  const waiting = state.drafts.filter((d) => d.status === 'waiting');
  if (!waiting.length) return { text: tr('Nothing needs you right now. If you want, connect another app in Account so I have more to work with.', 'Nada te necesita ahorita. Si quieres, conecta otra app en Cuenta para que tenga más con qué trabajar.'), pending: null };
  const cold = waiting.find((d) => d.cold);
  return {
    text: tr(
      `Start with Needs you on Home: ${waiting.length} ${waiting.length === 1 ? 'thing' : 'things'} to OK.${cold ? ` The note to ${cold.to} matters most.` : ''}`,
      `Empieza por Te necesita, en Inicio: ${waiting.length === 1 ? '1 cosa' : `${waiting.length} cosas`} para tu OK.${cold ? ` El mensaje a ${cold.to} es el más importante.` : ''}`,
    ),
    pending: null,
  };
}

const help = (): JackReply => ({
  text: tr(
    'I can tell you what’s waiting, walk you through your week, write a post or pause everything. Leads, Quotes, Regulars, Reviews and Money live on your Desk.',
    'Puedo decirte qué está pendiente, contarte cómo va tu semana, escribir una publicación o pausar todo. Clientes nuevos, Cotizaciones, Clientes fijos, Reseñas y Dinero están en tu Escritorio.',
  ),
  pending: null,
});

function planReply(state: PortalState): JackReply {
  if (!state.plan) return { text: tr('You’re not on a plan yet. Keani can walk you through Jack and Jacques. Want me to ask Keani to reach out?', 'Todavía no tienes un plan. Keani te puede explicar Jack y Jacques. ¿Le pido a Keani que te contacte?'), pending: { kind: 'ask-keani' } };
  const founding = Boolean(state.user?.founding);
  const plan = planPrice(state.plan.id, { founding });
  const cycle = cyclePrice(plan.monthly, state.plan.cycle);
  const every = { 1: tr('a month', 'al mes'), 3: tr('a quarter', 'al trimestre'), 12: tr('a year', 'al año') }[cycle.months];
  const per = cycle.months === 1
    ? tr(`${money(cycle.charge)} a month`, `${money(cycle.charge)} al mes`)
    : tr(`${money(cycle.charge)} ${every}, about ${money(cycle.perMonth)} a month`, `${money(cycle.charge)} ${every}, unos ${money(cycle.perMonth)} al mes`);
  const jacquesMonthly = money(planPrice('jacques', { founding }).monthly);
  const upsell = plan.phone
    ? tr('That includes me picking up your phone line.', 'Eso incluye que yo conteste tu línea de teléfono.')
    : tr(`If you want me answering calls too, that’s Jacques at ${jacquesMonthly} a month. Keani can switch you over.`, `Si quieres que también conteste llamadas, ese es Jacques, a ${jacquesMonthly} al mes. Keani te puede cambiar.`);
  return {
    text: tr(`You’re on ${plan.name}, ${plan.role}, billed ${cycle.label.toLowerCase()}: ${per}. ${upsell}`, `Tienes ${plan.name}, ${plan.role}, con pago ${cycle.label.toLowerCase()}: ${per}. ${upsell}`),
    pending: null,
  };
}

function confirm(pending: NonNullable<Pending>, state: PortalState): JackReply {
  if (pending.kind === 'rundown') return waitingReply(state);
  if (pending.kind === 'write-post') return postReply(state);
  if (pending.kind === 'ask-keani') return { text: tr('Done. Keani will reach out, usually the same business day.', 'Listo. Keani te va a contactar, casi siempre el mismo día hábil.'), pending: null };
  if (pending.kind === 'add-post') {
    const draft: Draft = {
      id: newId(), kind: 'post',
      to: pending.channel === 'facebook' ? tr('Your Facebook', 'Tu Facebook') : tr('Your Instagram', 'Tu Instagram'),
      channel: pending.channel, body: pending.body,
      why: tr('You asked for this week’s post in chat.', 'Pediste la publicación de esta semana en el chat.'), createdAt: nowIso(), status: 'waiting',
    };
    return { text: tr('Done. It’s in Needs you on Home. Tap OK there and I’ll post it.', 'Listo. Está en Te necesita, en Inicio. Toca OK ahí y la publico.'), pending: null, effect: { kind: 'add-draft', draft } };
  }
  if (pending.kind === 'pause') {
    if (state.paused) return { text: tr('I’m already paused. Nothing goes out until you say so.', 'Ya estoy en pausa. Nada sale hasta que tú digas.'), pending: null };
    return { text: tr('Paused. Nothing goes out until you resume. I’ll keep notes so we can pick up where we left off.', 'En pausa. Nada sale hasta que me reanudes. Voy tomando notas para seguir donde nos quedamos.'), pending: null, effect: { kind: 'set-paused', paused: true } };
  }
  if (!state.paused) return { text: tr('I’m already working. All good.', 'Ya estoy trabajando. Todo bien.'), pending: null };
  return { text: tr('Back on it. I’ll start with what’s waiting.', 'De vuelta. Empiezo con lo pendiente.'), pending: null, effect: { kind: 'set-paused', paused: false } };
}

// Questions about one of the desk tools get pointed at that tool instead of a shrug.
const toolAsks = (): { match: RegExp; reply: string }[] => [
  {
    match: /regulars?|due back|rebook|went quiet|come back|coming back|been back|lapsed|clientes fijos|volver a agendar/,
    reply: tr('That’s Regulars on your Desk. When someone’s due back, I draft the nudge there: tap it, read it, send it.', 'Eso está en Clientes fijos, en tu Escritorio. Cuando a alguien le toca volver, ahí te dejo el recordatorio en borrador: lo tocas, lo lees y lo envías.'),
  },
  {
    match: /\b(paid|pay me|outstanding|revenue|income|earn(ed)?|money (did|have) i)\b|how much (money )?(did|have) i (make|made)|made this (week|month)|cu[aá]nto (gan[eé]|dinero)|me pagaron/,
    reply: tr('Money on your Desk has it: who’s paid, who still owes you, and what’s coming in.', 'Está en Dinero, en tu Escritorio: quién ya pagó, quién te debe y lo que viene en camino.'),
  },
  {
    match: /\bquotes?\b|estimate|invoice|owes? me|unpaid|cotizaci|presupuesto|factura|me debe/,
    reply: tr('Quotes on your Desk has it. Say the job out loud and I’ll write it up, then chase it until it’s paid.', 'Está en Cotizaciones, en tu Escritorio. Dime el trabajo en voz alta y yo lo escribo, y le doy seguimiento hasta que te paguen.'),
  },
  {
    match: /\bleads?\b|new customers?|find (me )?(customers|clients|work)|who (to|should i) call|clientes nuevos|a qui[eé]n llamo/,
    reply: tr('Leads on your Desk. That’s where I line up people to call, with what to say.', 'En Clientes nuevos, en tu Escritorio. Ahí te junto gente a quien llamar, con lo que puedes decirle.'),
  },
  {
    match: /\breviews?\b|rating|stars?\b|rese[ñn]as?|estrellas/,
    reply: tr('Reviews on your Desk. I line up happy customers to ask, and draft replies for your OK.', 'En Reseñas, en tu Escritorio. Te junto clientes contentos a quienes pedirles una, y dejo respuestas en borrador para tu OK.'),
  },
];

export function jackReply(input: string, state: PortalState, pending: Pending): JackReply {
  const reply = answer(chipInEnglish(input), state, pending);
  // Never say the exact same thing twice in a row; it reads like a broken bot.
  const lastJack = [...state.chat].reverse().find((m) => m.from === 'jack');
  if (lastJack?.text === reply.text && !reply.effect) {
    // A repeated offer keeps its chips, so the words must stay an offer too.
    if (reply.pending) return { ...reply, text: tr(`Just checking. ${reply.text}`, `Solo para confirmar. ${reply.text}`) };
    if (reply.text === fallback()) return { ...reply, text: help().text };
    if (reply.text === rudeReply()) return { ...reply, text: tr('Heard. Tap the help button up top and Keani sees it today.', 'Entendido. Toca el botón de ayuda arriba y Keani lo ve hoy.') };
    if (reply.text === help().text) {
      const first = state.user?.firstName;
      return { ...reply, text: tr(`Still here, ${first || 'friend'}. Try one of the buttons below, or ask for Keani.`, `Aquí sigo${first ? `, ${first}` : ''}. Prueba uno de los botones de abajo, o pide hablar con Keani.`) };
    }
    // A real answer asked for twice is still the answer; just don't make it look like a glitch.
    return { ...reply, text: tr(`Same as a minute ago: ${reply.text}`, `Lo mismo que hace un minuto: ${reply.text}`) };
  }
  return reply;
}

// The matching below is written for English; a tapped Spanish chip is read as its English twin.
function chipInEnglish(input: string) {
  const es = chips('es');
  const en = chips('en');
  const key = (Object.keys(es) as (keyof typeof es)[]).find((k) => es[k] === input);
  return key ? en[key] : input;
}

const fallback = () => tr('Not sure I followed. I can walk you through the week, tell you what’s waiting, or write a post.', 'No estoy seguro de haber entendido. Puedo contarte cómo va la semana, decirte qué está pendiente o escribir una publicación.');
const rudeReply = () => tr('Fair. Tell me what’s off and I’ll pass it to Keani so it gets fixed.', 'Tienes razón. Dime qué está mal y se lo paso a Keani para que lo arregle.');
const NO_SENDING = /\b(don'?t|do not|dont|stop|no more|quit|never)\b.*\b(post|send|text|repl|email|messag|dm|contact)|without (asking|checking|my ok)/;
const CANCEL = /\b(cancel|unsubscribe|end)\b.*\b(service|subscription|plan|account|this|boxcutter|jack)\b|^i want to cancel|^cancel( it)?$|stop paying/;
const POST_STATUS = /\b(did|have|has) (you|it|that)\b.*\b(post|go out|went out|sen[dt])|^(post|send) it\b|is it (posted|live|up)|when (will|does|do) (it|that|they) (go|post|send)/;
const CANT_DO = /\b(call (them|him|her|back|[a-z]+ back)|phone (them|him|her)|send \$|\$\d+ to|pay (my|the|him|her|them)|transfer|venmo|zelle|reschedule|move (her|him|them|[a-z]+) to|book (a|an|the|her|him|them)|text (my|her|him|them|\w+)( \w+)? (that|to say|saying)|delete my (data|account))\b/;
const PRICE_CHANGE = /\b(change|raise|lower|update|set|bump|up) (my |the |our )?(price|rate)s?\b|\bnew (price|rate)s?\b/;
const REVISE = /shorter|longer|another|different|try again|something (about|else|for)|redo|rewrite|more fun|less|m[aá]s corta|m[aá]s larga|otra|diferente/;
const isPostOffer = (text?: string) => !!text && /^(Here’s one for|Aquí va una para) (Instagram|Facebook)/.test(text);
const BOT = /\bare you (a |an )?(bot|robot|ai|a\.i\.|real|human|person)\b|^(bot|ai|robot)\??$/;
const RUDE = /useless|\bsuck|stupid|\bdumb\b|\bhate\b|terrible|\bwtf\b|garbage|trash|worst|annoying/;
const OTHER_PERIOD = /last week|previous week|this month|last month|compare|last year|this year/;
const DETAIL = /\b(more|context|details?|specifics?|elaborate|explain|break (it|that) down|like what|such as|which ones?|what exactly)\b|what (was|got|did you get) (done|sent)|what did you send|who did you/;
const PLAN = /price|pricing|\bplan\b|cost|owe you|pay(ing)? (you|for)|\bbill|charge|upgrade|jacques|subscription|worth it/;
const isRundown = (text?: string) => !!text && /^(Good week|Today I|Still early|Buena semana|Hoy:|Apenas empieza)/.test(text);

function answer(input: string, state: PortalState, pending: Pending): JackReply {
  const text = input.trim().toLowerCase();
  const first = state.user?.firstName;
  const name = first || 'there';
  const lastJack = [...state.chat].reverse().find((m) => m.from === 'jack')?.text;

  if (pending && has(text, YES)) return confirm(pending, state);
  if (has(text, CANCEL)) {
    return { text: tr('I’ll pass that to Keani, who’ll sort it out with you, usually the same business day. Want me to pause everything in the meantime?', 'Se lo paso a Keani, que lo arregla contigo, casi siempre el mismo día hábil. ¿Quieres que pause todo mientras?'), pending: state.paused ? null : { kind: 'pause' } };
  }
  if (has(text, NO_SENDING)) {
    return {
      text: tr(
        `Nothing goes out without your OK. Every text, post and reply waits in Needs you.${state.paused ? ' And I’m paused right now.' : ' Want me to pause everything too?'}`,
        `Nada sale sin tu OK. Cada texto, publicación y respuesta espera en Te necesita.${state.paused ? ' Y ahorita estoy en pausa.' : ' ¿Quieres que también pause todo?'}`,
      ),
      pending: state.paused ? null : { kind: 'pause' } };
  }
  // Only short replies count as a plain no; "don't send anything to anyone" is its own request.
  if (pending && has(text, NO) && text.split(/\s+/).length <= 3) {
    return {
      text: pending.kind === 'add-post'
        ? tr('No problem. Ask any time you want another one.', 'No hay problema. Pídeme otra cuando quieras.')
        : tr('Got it, I’ll keep going.', 'Entendido, sigo con lo mío.'),
      pending: null,
    };
  }

  if (has(text, /\bresume\b|un ?pause|start (again|back)|keep going|turn (it|you) back on|reanuda|despausa|vuelve a empezar/)) {
    if (!state.paused) return { text: tr('I’m already working. Want to see what’s waiting?', 'Ya estoy trabajando. ¿Quieres ver qué está pendiente?'), pending: { kind: 'rundown' } };
    return { text: tr('Want me to pick back up? Drafts will start coming through again, still waiting for your OK.', '¿Retomo? Los borradores vuelven a llegar, siempre esperando tu OK.'), pending: { kind: 'resume' } };
  }
  if (has(text, /\b(pause|stop|hold off|freeze)\b|pausa|det[eé]n|para todo/)) {
    if (state.paused) return { text: tr('I’m already paused. Tap Resume when you’re ready.', 'Ya estoy en pausa. Toca Reanudar cuando estés listo.'), pending: null };
    return { text: tr('Want me to pause everything? Nothing goes out and I stop drafting until you resume.', '¿Pauso todo? Nada sale y dejo de escribir borradores hasta que me reanudes.'), pending: { kind: 'pause' } };
  }
  if (has(text, BOT)) return { text: tr('I’m Jack, your part-timer. I handle the texts, email and DMs, and Keani, a real person, checks in on my work. Want Keani to reach out?', 'Soy Jack, tu ayudante de medio tiempo. Me encargo de los textos, el correo y los mensajes directos, y Keani, una persona real, revisa mi trabajo. ¿Quieres que Keani te contacte?'), pending: { kind: 'ask-keani' } };
  if (has(text, /keani|human|real person|talk to (someone|somebody)|call me|persona real|hablar con alguien|ll[aá]mame/)) {
    return { text: tr('I’ll pass it to Keani, who answers in business hours, usually same day. If it’s an emergency, tap the help button up top.', 'Se lo paso a Keani, que responde en horario de oficina, casi siempre el mismo día. Si es una emergencia, toca el botón de ayuda arriba.'), pending: null };
  }
  if (has(text, /\b(connect|link|hook up)\b|add (my )?(gmail|calendar|instagram|facebook|quickbooks|square|account)/)) {
    return { text: tr('Go to Account, then Connected accounts, and tap the app to sign in. I can only read what you connect. Nothing gets sent from it without your OK.', 'Ve a Cuenta, luego a Cuentas conectadas, y toca la app para entrar. Solo puedo leer lo que conectas. Nada se envía desde ahí sin tu OK.'), pending: null };
  }
  if (has(text, PRICE_CHANGE)) return { text: tr('Your prices are yours to set. Tell Keani the new ones and I’ll use them in every quote from then on. Want me to pass it along?', 'Tus precios los pones tú. Dile a Keani los nuevos y los uso en cada cotización desde ahí. ¿Se lo paso?'), pending: { kind: 'ask-keani' } };
  if (isPostOffer(lastJack) && has(text, REVISE)) return postReply(state, lastJack?.includes('Facebook') ? 'facebook' : 'instagram');
  if (has(text, CANT_DO)) return { text: tr('That one I can’t do from here yet. Want me to pass it to Keani?', 'Eso todavía no lo puedo hacer desde aquí. ¿Se lo paso a Keani?'), pending: { kind: 'ask-keani' } };
  if (has(text, POST_STATUS)) return postStatusReply(state);
  if (has(text, /\b(send|post) (it|them|that|those)\b/)) return sendItReply(state);
  if (has(text, /^(why|who|which ones?|who'?s that|who is (that|it)|who are they|for who)\??$/)) return whoReply(state);
  if (has(text, /\bconfirm(ed)?\b|appointments?|schedule|booked|bookings?|calendar|tomorrow|confirm[oó]|citas?|agenda|calendario|ma[ñn]ana/)) return bookedReply(state);
  if (has(text, /waiting|needs? (me|you)|approve|to do|anything for me|drafts?\b|pendiente|te necesita|aprobar|borrador/)) return waitingReply(state);
  if (has(text, /owe you/)) return planReply(state);
  const tool = toolAsks().find((t) => has(text, t.match));
  if (tool) return { text: tool.reply, pending: null };
  if (has(text, /\b(post|instagram|facebook|caption|social)\b|publicaci[oó]n|publica/)) return postReply(state, /facebook/.test(text) ? 'facebook' : 'instagram');
  if (has(text, DETAIL) && !has(text, PLAN)) {
    if (/^(Here’s what I did|That’s the whole list|That’s everything|Esto hice|Eso es todo)/.test(lastJack ?? '')) {
      return { text: tr('That’s everything so far this week. Want to hear what’s waiting instead?', 'Eso es todo lo de esta semana. ¿Mejor te digo qué está pendiente?'), pending: { kind: 'rundown' } };
    }
    return detailReply(state);
  }
  if (has(text, OTHER_PERIOD)) return { ...weekReply(state), text: tr(`I only look back a week for now. ${weekReply(state).text}`, `Por ahora solo miro una semana atrás. ${weekReply(state).text}`) };
  if (has(text, /week|how.*(going|doing)|update|progress|results|semana|c[oó]mo va|resultados/)) return weekReply(state);
  if (has(text, /today|what did you do|so far|been up to|hoy|qu[eé] hiciste/)) return todayReply(state);
  if (has(text, PLAN)) return planReply(state);
  if (has(text, /^(help|\?+)$|what (can|do) you do|how does (this|it) work|what are you for|necesito ayuda|ayuda|qu[eé] puedes hacer/)) return help();
  if (has(text, /your name|who are you|qui[eé]n eres|c[oó]mo te llamas/)) return { text: tr(`I’m Jack, the part-timer for ${state.user?.business || 'your business'}.`, `Soy Jack, el ayudante de medio tiempo de ${state.user?.business || 'tu negocio'}.`), pending: null };
  if (has(text, /what should i do|where do i start|what now|what next|what do i do|qu[eé] hago|por d[oó]nde empiezo/)) return nextReply(state);
  if (has(text, /\b(safe|secure|privacy|private)\b|who can see|segur|privad|qui[eé]n puede ver/)) return { text: tr('Only you and Keani see this. I read the apps you connect but never change them, and nothing goes out without your OK.', 'Solo tú y Keani ven esto. Leo las apps que conectas pero nunca las cambio, y nada sale sin tu OK.'), pending: null };
  if (has(text, /notification|notificaci/)) return { text: tr('Account, then Notifications. You pick what pings you and when.', 'Cuenta, luego Notificaciones. Tú eliges qué te avisa y cuándo.'), pending: null };
  if (has(text, /^(hola|buenos|buenas)\b/)) {
    if (getLang() === 'en') return { text: `Hola, ${name}. I mostly speak English for now. Want the quick rundown of what’s waiting?`, pending: { kind: 'rundown' } };
    if (!state.drafts.some((d) => d.status === 'waiting')) return { text: `Hola${first ? `, ${first}` : ''}. Nada te necesita ahorita. Pregúntame cómo va la semana, o pídeme una publicación.`, pending: null };
    return { text: `Hola${first ? `, ${first}` : ''}. ¿Quieres el resumen rápido de lo que está pendiente?`, pending: { kind: 'rundown' } };
  }
  if (has(text, /^(hi|hey|hello|yo|sup|morning|good (morning|afternoon|evening))\b/)) {
    if (!state.drafts.some((d) => d.status === 'waiting')) return { text: tr(`Hey ${name}. Nothing needs you right now. Ask how the week’s going, or for a post.`, `Hola${first ? `, ${first}` : ''}. Nada te necesita ahorita. Pregúntame cómo va la semana, o pídeme una publicación.`), pending: null };
    return { text: tr(`Hey ${name}. Want the quick rundown of what’s waiting?`, `Hola${first ? `, ${first}` : ''}. ¿Quieres el resumen rápido de lo que está pendiente?`), pending: { kind: 'rundown' } };
  }
  if (has(text, /gracias/)) return { text: tr('De nada. I’ll keep things moving.', 'De nada. Yo sigo avanzando.'), pending: null };
  if (has(text, /thank|thanks|thx|ty\b|appreciate|nice|great|perfect|awesome|🙏|❤️|🔥|genial|perfecto|excelente/)) return { text: tr('Anytime. I’ll keep things moving.', 'Cuando quieras. Yo sigo avanzando.'), pending: null };
  if (has(text, RUDE)) return { text: rudeReply(), pending: null };
  if (has(text, /^(ok|okay|k|kk|cool|got it|alright|bet|word|lol|haha|👍|👌|vale|entendido|jaja)/)) return { text: tr('Cool. I’ll keep things moving.', 'Va. Yo sigo avanzando.'), pending: null };
  if (has(text, YES)) return { text: tr('Happy to. Tap one of the buttons below and I’ll take it from there.', 'Con gusto. Toca uno de los botones de abajo y yo me encargo.'), pending: null };
  if (has(text, NO)) return { text: tr('No worries. I’m here if you need anything.', 'No te preocupes. Aquí estoy si necesitas algo.'), pending: null };

  // Right after a rundown, an unclear follow-up is almost always "tell me more".
  if (isRundown(lastJack)) return detailReply(state);
  return { text: fallback(), pending: null };
}

/** Longer replies "type" longer, within a range that still feels quick. */
export const typingMs = (reply: string) => Math.min(1400, Math.max(600, 500 + reply.length * 5));
