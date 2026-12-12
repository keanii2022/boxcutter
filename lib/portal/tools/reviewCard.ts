// Review card: turns whatever review link the owner pastes into one clean URL, plus the words and QR for the card.
import QRCode from 'qrcode';
import type { Visit } from '../kinds';
import { tr } from '../lang';

export type ReviewSite = 'google' | 'yelp' | 'facebook' | 'nextdoor' | 'other';

export interface ReviewCard {
  link: string;
  site: ReviewSite;
  /** False for a Google link that opens the listing instead of the review box. */
  direct: boolean;
  savedAt: string;
  /** Language on the card and in the message; English when missing. */
  lang?: CardLang;
}

export type LinkResult =
  | { ok: true; link: string; site: ReviewSite; direct: boolean }
  | { ok: false; error: string };

// Past this a QR gets too dense to scan off a small card or a phone screen.
const MAX_LINK = 300;

const notALink = () => tr('That doesn’t look like a link. Paste the review link you copied.', 'Eso no parece un enlace. Pega el enlace de reseñas que copiaste.');

// Ad and share trackers make the QR denser and mean nothing to the review page.
const TRACKING = /^(utm_|fbclid$|gclid$|gbraid$|wbraid$|srsltid$|igshid$|mc_cid$|mc_eid$|ref_src$)/;

const SITE_HOSTS: [ReviewSite, RegExp][] = [
  ['yelp', /(^|\.)yelp\.[a-z.]+$/],
  ['facebook', /(^|\.)(facebook\.com|fb\.com|fb\.me)$/],
  ['nextdoor', /(^|\.)nextdoor\.[a-z.]+$/],
];

const writeReviewUrl = (placeId: string) => `https://search.google.com/local/writereview?placeid=${placeId}`;

// Place IDs are url-safe base64. A business's starts with "ChIJ"; inside Google's own link other shapes show up too.
const PLACE_ID_CHARS = /^[A-Za-z0-9_-]{20,300}$/;
const looksLikePlaceId = (text: string) => PLACE_ID_CHARS.test(text) && text.startsWith('ChIJ');
const looseGooglePlaceId = (text: string) => PLACE_ID_CHARS.test(text) && /[A-Z]/.test(text) && /[a-z]/.test(text);

function googleLink(url: URL): LinkResult | null {
  const host = url.hostname;
  if (host === 'g.page') {
    const id = url.pathname.match(/^\/r\/([^/]+)/)?.[1];
    if (!id) return { ok: true, link: url.href, site: 'google', direct: false };
    return { ok: true, link: `https://g.page/r/${id}/review`, site: 'google', direct: true };
  }
  if (host === 'search.google.com' && url.pathname.startsWith('/local/writereview')) {
    const placeId = url.searchParams.get('placeid');
    if (!placeId || !looseGooglePlaceId(placeId)) {
      return { ok: false, error: 'That Google link is missing its place ID. Copy it again from Get more reviews.' };
    }
    return { ok: true, link: writeReviewUrl(placeId), site: 'google', direct: true };
  }
  const isGoogle = /(^|\.)google\.[a-z.]+$/.test(host) || host === 'maps.app.goo.gl' || host === 'goo.gl' || host === 'g.co';
  return isGoogle ? { ok: true, link: url.href, site: 'google', direct: false } : null;
}

export function parseReviewLink(input: string): LinkResult {
  const text = input.trim();
  if (!text) return { ok: false, error: tr('Paste your review link first.', 'Primero pega tu enlace de reseñas.') };

  // People paste whole messages ("Review us here: https://..."), so pull out the link itself.
  const found = text.match(/https?:\/\/\S+/i)?.[0] ?? (/\s/.test(text) ? '' : text);
  // A link at the end of a sentence drags its period, comma or closing bracket along.
  const token = found.replace(/[.,;:!?)\]}'"”’>]+$/, '');
  if (!token) return { ok: false, error: notALink() };

  if (looksLikePlaceId(token)) return { ok: true, link: writeReviewUrl(token), site: 'google', direct: true };

  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(token) ? token : `https://${token}`);
  } catch {
    return { ok: false, error: notALink() };
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return { ok: false, error: tr('That doesn’t look like a web link. It should start with https://', 'Eso no parece un enlace web. Debe empezar con https://') };
  }
  url.protocol = 'https:';
  url.hash = '';
  url.hostname = url.hostname.replace(/^www\./, '');
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(url.hostname)) return { ok: false, error: notALink() };
  [...url.searchParams.keys()].filter((key) => TRACKING.test(key)).forEach((key) => url.searchParams.delete(key));

  const result: LinkResult = googleLink(url) ?? {
    ok: true,
    link: url.href,
    site: SITE_HOSTS.find(([, pattern]) => pattern.test(url.hostname))?.[0] ?? 'other',
    direct: true,
  };
  if (result.ok && result.link.length > MAX_LINK) {
    return {
      ok: false,
      error: tr('That link is too long to scan well. Use the short review link Google gives you.', 'Ese enlace es muy largo para escanearse bien. Usa el enlace corto de reseñas que te da Google.'),
    };
  }
  return result;
}

export const SITE_NAMES: Record<ReviewSite, string> = {
  google: 'Google', yelp: 'Yelp', facebook: 'Facebook', nextdoor: 'Nextdoor', other: 'your review page',
};

/** The link as people would type it: no https://, no trailing slash. */
export const shownLink = (link: string) => link.replace(/^https?:\/\//, '').replace(/\/$/, '');

export interface QrModules {
  size: number;
  /** One SVG path covering every dark module, one unit per module. */
  path: string;
  dark: (x: number, y: number) => boolean;
}

// Q-level error correction so a scuffed or folded counter card still scans.
export function qrModules(link: string): QrModules {
  const { modules } = QRCode.create(link, { errorCorrectionLevel: 'Q' });
  const { size } = modules;
  const dark = (x: number, y: number) => modules.get(y, x) === 1;
  let path = '';
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!dark(x, y)) continue;
      const start = x;
      while (x + 1 < size && dark(x + 1, y)) x++;
      const run = x - start + 1;
      path += `M${start} ${y}h${run}v1h-${run}z`;
    }
  }
  return { size, path, dark };
}

export interface AskWords {
  visit: Visit;
  person: string;
  business: string;
  owner: string;
}

export type CardLang = 'en' | 'es' | 'both';

export const CARD_LANGS: CardLang[] = ['en', 'es', 'both'];
export const langName = (lang: CardLang) => ({ en: 'English', es: 'Español', both: tr('Both', 'Ambos') })[lang];

const VISIT_ES: Record<Visit, string> = {
  appointment: 'cita', job: 'trabajo', order: 'pedido', project: 'proyecto', class: 'clase', booking: 'reserva', session: 'sesión',
};

export interface CardText {
  headline: string;
  line: string;
  scan: string;
}

// Neutral on purpose: Google's rules say not to steer only happy customers toward reviews.
export function cardText(w: AskWords, lang: CardLang = 'en'): CardText {
  const en = { headline: `How was your ${w.visit}?`, line: 'A quick review helps a lot.', scan: 'Point your phone camera here' };
  const es = { headline: `¿Qué tal su ${VISIT_ES[w.visit]}?`, line: 'Una reseña rápida nos ayuda mucho.', scan: 'Apunte la cámara de su teléfono aquí' };
  if (lang === 'en') return en;
  if (lang === 'es') return es;
  return { headline: en.headline, line: es.headline, scan: `${en.scan} · Apunte su cámara aquí` };
}

export function askMessage(w: AskWords, link: string, lang: CardLang = 'en') {
  const en =
    `Hi! Thanks again for your ${w.visit}${w.business ? ` with ${w.business}` : ''}. Would you leave a quick review? ` +
    'Honest feedback really helps a small business like mine, and it only takes a minute.';
  const es =
    `¡Hola! Gracias de nuevo por su ${VISIT_ES[w.visit]}${w.business ? ` con ${w.business}` : ''}. ¿Nos dejaría una reseña rápida? ` +
    'Su opinión sincera ayuda mucho a un negocio pequeño como el mío, y solo toma un minuto.';
  const thanks = lang === 'es' ? 'Mil gracias' : lang === 'both' ? 'Thank you / Mil gracias' : 'Thanks so much';
  const sign = w.owner ? `\n\n${thanks},\n${w.owner}` : `\n\n${thanks}!`;
  const words = lang === 'en' ? en : lang === 'es' ? es : `${en}\n\n${es}`;
  const subjectEn = w.business ? `A quick favor from ${w.business}` : 'A quick favor';
  const subjectEs = w.business ? `Un pequeño favor de ${w.business}` : 'Un pequeño favor';
  return {
    subject: lang === 'es' ? subjectEs : subjectEn,
    body: `${words}\n\n${link}${sign}`,
  };
}

/** What to say out loud when handing over the card at the counter or the door. */
export function counterLine(w: AskWords, site: ReviewSite, lang: CardLang = 'en') {
  const where = site === 'other' ? '' : ` on ${SITE_NAMES[site]}`;
  // Hand it over to scan later: Google's rules frown on asking for reviews on the spot.
  const en = `Take one of these. If you get a minute later, an honest review${where} really helps us.`;
  const es = `Llévese una. Si tiene un minuto más tarde, una reseña sincera${where ? ` en ${SITE_NAMES[site]}` : ''} nos ayuda mucho.`;
  return lang === 'en' ? en : lang === 'es' ? es : `${en}\n${es}`;
}
