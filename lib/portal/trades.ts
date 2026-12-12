// The owner's line of work, and the small bits of sample wording that change with it.
// Bigger per-trade sets (price books, leads, post photos) live next to the tool that uses them.
// Public repo: every example here is invented.
import { tr } from './lang';
import type { PortalUser, Trade } from './types';

export const trades = (): { id: Trade; label: string }[] => [
  { id: 'groomer', label: tr('Pet grooming', 'Estética de mascotas') },
  { id: 'cleaner', label: tr('Cleaning', 'Limpieza') },
  { id: 'landscaper', label: tr('Landscaping', 'Jardinería') },
  { id: 'handyman', label: tr('Handyman', 'Reparaciones') },
];

// Word starts, not substrings, so "Carpet Cleaning" isn't read as a pet business.
const KEYWORDS: [Trade, RegExp][] = [
  ['groomer', /groom|\bpaws?\b|\bpets?\b|\bdog/i],
  ['cleaner', /clean|\bmaids?\b|janitor/i],
  ['landscaper', /\blawn|landscap|\byards?\b|garden|\btrees?\b/i],
];

export function guessTrade(businessName: string): Trade {
  return KEYWORDS.find(([, words]) => words.test(businessName))?.[0] ?? 'handyman';
}

/** No user means the demo fallbacks are showing, and those are the groomer's. */
export function tradeOf(user: PortalUser | null | undefined): Trade {
  if (!user) return 'groomer';
  return user.trade ?? guessTrade(user.business);
}

/** "Bright Paws Mobile Grooming" reads better as "Bright Paws" in a text. */
export const shortBusiness = (business: string) =>
  business.replace(/\s+(mobile\s+)?(groom(ing|ers?)|cleaning( services?)?|landscaping)$/i, '').trim() || business;

export interface TradeWords {
  /** The everyday job, as in "due for your next ___". */
  job: string;
  /** Past-tense job line on a review ask, as in "Groomed 3 days ago". */
  doneLine: string;
  /** Why the owner couldn't pick up, finishing "I'm ___ right now". */
  busy: string;
  quoteExamples: string[];
  quoteMiss: string;
  /** Lead emails: the subject start and what a walkthrough shows. */
  pitchSubject: string;
  walkthrough: string;
  /** Posts Jack offers to write in chat. */
  chatPosts: string[];
}

function groomerWords(): TradeWords {
  return {
    job: tr('groom', 'arreglo'),
    doneLine: tr('Groomed', 'Arreglado'),
    busy: tr('with a pup', 'con un perrito'),
    quoteExamples: [
      tr('Full groom for two doodles Saturday', 'Arreglo completo para dos doodles el sábado'),
      tr('Bath and nails for Maria’s dog', 'Baño y uñas para el perro de Maria'),
      tr('Cat groom and nails for Hana tomorrow', 'Arreglo y uñas para el gato de Hana mañana'),
      tr('Flea bath and teeth for Dev’s schnauzer', 'Baño antipulgas y dientes para el schnauzer de Dev'),
    ],
    quoteMiss: tr('I didn’t catch a service. Try “full groom”, “bath”, or “nails”.', 'No entendí el servicio. Prueba “arreglo completo”, “baño” o “uñas”.'),
    pitchSubject: tr('Grooming', 'Estética canina'),
    walkthrough: tr('how a grooming day would work', 'cómo funcionaría un día de arreglos'),
    chatPosts: [
      tr('Fresh cut, zero car rides. This week the van is in Noe Valley Tuesday and the Mission Thursday. Reply or DM to grab a spot before they fill.', 'Corte fresco, cero viajes en carro. Esta semana la van está en Noe Valley el martes y en la Mission el jueves. Responde o manda DM para apartar tu lugar antes de que se llenen.'),
      tr('Muddy paws season is here. A bath and tidy at your curb takes about an hour and your pup never leaves the block. A few openings left this week.', 'Llegó la temporada de patitas con lodo. Un baño y retoque frente a tu casa toma como una hora y tu perrito ni sale de la cuadra. Quedan pocos lugares esta semana.'),
      tr('Shout out to every nervous pup who came out of the van looking like a champ this week. New clients get 10% off their first groom through Sunday.', 'Un saludo a cada perrito nervioso que salió de la van como campeón esta semana. Clientes nuevos tienen 10% menos en su primer arreglo hasta el domingo.'),
    ],
  };
}

function cleanerWords(): TradeWords {
  return {
    job: tr('clean', 'limpieza'),
    doneLine: tr('Cleaned', 'Limpiado'),
    busy: tr('on a job', 'en un trabajo'),
    quoteExamples: [
      tr('Deep clean for Maria’s house Friday', 'Limpieza profunda para la casa de Maria el viernes'),
      tr('Move-out clean and oven for two units Saturday', 'Limpieza de mudanza y horno para dos unidades el sábado'),
      tr('Standard clean and windows for Dev tomorrow', 'Limpieza normal y ventanas para Dev mañana'),
    ],
    quoteMiss: tr('I didn’t catch a service. Try “deep clean”, “move-out”, or “windows”.', 'No entendí el servicio. Prueba “limpieza profunda”, “mudanza” o “ventanas”.'),
    pitchSubject: tr('Cleaning', 'Limpieza'),
    walkthrough: tr('how a cleaning schedule would work', 'cómo funcionaría un horario de limpieza'),
    chatPosts: [
      tr('Come home to a clean house this Friday. I have two openings left in Noe Valley and the Mission. Reply or DM to grab one.', 'Llega a una casa limpia este viernes. Me quedan dos lugares en Noe Valley y la Mission. Responde o manda DM para apartar uno.'),
      tr('Moving out this month? A move-out clean gets your deposit back and takes one less thing off your list. Booking now.', '¿Te mudas este mes? Una limpieza de mudanza te ayuda a recuperar tu depósito y es una cosa menos en tu lista. Ya estoy agendando.'),
      tr('Every oven has a story. This one took an hour and a lot of elbow grease. New clients get 10% off their first clean through Sunday.', 'Cada horno tiene su historia. Este tomó una hora y mucho esfuerzo. Clientes nuevos tienen 10% menos en su primera limpieza hasta el domingo.'),
    ],
  };
}

function landscaperWords(): TradeWords {
  return {
    job: tr('yard visit', 'visita al jardín'),
    doneLine: tr('Yard done', 'Jardín listo'),
    busy: tr('out on a yard', 'en un jardín'),
    quoteExamples: [
      tr('Mow and edge for Maria Saturday', 'Cortar y bordear el pasto para Maria el sábado'),
      tr('Yard cleanup and hedges for Ben tomorrow', 'Limpieza de jardín y setos para Ben mañana'),
      tr('Tree trim and fresh mulch for Priya Friday', 'Poda de árbol y mantillo nuevo para Priya el viernes'),
    ],
    quoteMiss: tr('I didn’t catch a service. Try “mow”, “hedges”, or “cleanup”.', 'No entendí el servicio. Prueba “cortar pasto”, “setos” o “limpieza”.'),
    pitchSubject: tr('Yard care', 'Cuidado de jardín'),
    walkthrough: tr('how regular yard care would work', 'cómo funcionaría el cuidado regular del jardín'),
    chatPosts: [
      tr('Spring cleanup spots are filling up. I’m in Noe Valley Tuesday and Bernal Thursday. Reply or DM to get on the list.', 'Se están llenando los lugares para la limpieza de primavera. Estoy en Noe Valley el martes y en Bernal el jueves. Responde o manda DM para apuntarte.'),
      tr('Fresh stripes, clean edges, hedges back in shape. Weekly and every-other-week mowing is open in your neighborhood.', 'Pasto parejo, bordes limpios, setos en forma. Hay lugar para corte semanal o cada dos semanas en tu colonia.'),
      tr('Leaves don’t rake themselves. A full yard cleanup takes me one morning. New clients get 10% off their first visit through Sunday.', 'Las hojas no se juntan solas. Una limpieza completa del jardín me toma una mañana. Clientes nuevos tienen 10% menos en su primera visita hasta el domingo.'),
    ],
  };
}

function handymanWords(): TradeWords {
  return {
    job: tr('visit', 'visita'),
    doneLine: tr('Job done', 'Trabajo hecho'),
    busy: tr('on a job', 'en un trabajo'),
    quoteExamples: [
      tr('Mount a TV and hang shelves for Maria Friday', 'Montar una tele y colgar repisas para Maria el viernes'),
      tr('Leaky faucet and a door for Ben tomorrow', 'Llave que gotea y una puerta para Ben mañana'),
      tr('Patch drywall and paint a room for Priya', 'Resanar tablaroca y pintar un cuarto para Priya'),
    ],
    quoteMiss: tr('I didn’t catch a job. Try “mount a TV”, “drywall”, or “faucet”.', 'No entendí el trabajo. Prueba “montar tele”, “tablaroca” o “llave”.'),
    pitchSubject: tr('Repairs', 'Reparaciones'),
    walkthrough: tr('how I’d handle your fix-it list', 'cómo me encargaría de tu lista de arreglos'),
    chatPosts: [
      tr('Got a fix-it list that keeps growing? I can knock out most of it in one visit. Openings this Tuesday and Thursday.', '¿Tu lista de arreglos no deja de crecer? Puedo sacar casi todo en una visita. Hay lugar este martes y jueves.'),
      tr('That drywall hole behind the door counts. Patch, prime and paint in an afternoon, and you’d never know it was there.', 'Ese hoyo en la pared detrás de la puerta cuenta. Resano, sello y pinto en una tarde, y ni se nota que estuvo ahí.'),
      tr('TVs mounted, shelves hung, doors that finally close. New clients get 10% off their first visit through Sunday.', 'Teles montadas, repisas colgadas, puertas que por fin cierran. Clientes nuevos tienen 10% menos en su primera visita hasta el domingo.'),
    ],
  };
}

const WORDS: Record<Trade, () => TradeWords> = { groomer: groomerWords, cleaner: cleanerWords, landscaper: landscaperWords, handyman: handymanWords };

/** The trade's words in the current language. */
export const tradeWords = (trade: Trade) => WORDS[trade]();

/** Same words keyed by trade; each read builds them in the current language. Prefer tradeWords(). */
export const TRADE_WORDS = {
  get groomer() { return groomerWords(); },
  get cleaner() { return cleanerWords(); },
  get landscaper() { return landscaperWords(); },
  get handyman() { return handymanWords(); },
} as Record<Trade, TradeWords>;

export const wordsFor = (user: PortalUser | null | undefined) => tradeWords(tradeOf(user));
