// Review card: turns whatever review link the owner pastes into one clean URL, plus the words and QR for the card.
import QRCode from 'qrcode';

export type ReviewSite = 'google' | 'yelp' | 'facebook' | 'nextdoor' | 'other';

export interface ReviewCard {
  link: string;
  site: ReviewSite;
  /** False for a Google link that opens the listing instead of the review box. */
  direct: boolean;
  savedAt: string;
}

export type LinkResult =
  | { ok: true; link: string; site: ReviewSite; direct: boolean }
  | { ok: false; error: string };

// Past this a QR gets too dense to scan off a small card.
const MAX_LINK = 500;

const NOT_A_LINK = 'That doesn’t look like a link. Paste the one you copied from Google.';

const SITE_HOSTS: [ReviewSite, RegExp][] = [
  ['yelp', /(^|\.)yelp\.[a-z.]+$/],
  ['facebook', /(^|\.)(facebook\.com|fb\.com|fb\.me)$/],
  ['nextdoor', /(^|\.)nextdoor\.[a-z.]+$/],
];

const writeReviewUrl = (placeId: string) => `https://search.google.com/local/writereview?placeid=${placeId}`;

// Place IDs are url-safe base64 with no dots or slashes, almost always starting "ChIJ".
function looksLikePlaceId(text: string) {
  if (!/^[A-Za-z0-9_-]{20,300}$/.test(text)) return false;
  return text.startsWith('ChIJ') || (/[A-Z]/.test(text) && /[a-z]/.test(text) && /\d/.test(text));
}

function googleLink(url: URL): LinkResult | null {
  const host = url.hostname;
  if (host === 'g.page') {
    const id = url.pathname.match(/^\/r\/([^/]+)/)?.[1];
    if (!id) return { ok: true, link: url.href, site: 'google', direct: false };
    return { ok: true, link: `https://g.page/r/${id}/review`, site: 'google', direct: true };
  }
  if (host === 'search.google.com' && url.pathname.startsWith('/local/writereview')) {
    const placeId = url.searchParams.get('placeid');
    if (!placeId || !looksLikePlaceId(placeId)) {
      return { ok: false, error: 'That Google link is missing its place ID. Copy it again from Get more reviews.' };
    }
    return { ok: true, link: writeReviewUrl(placeId), site: 'google', direct: true };
  }
  const isGoogle = /(^|\.)google\.[a-z.]+$/.test(host) || host === 'maps.app.goo.gl' || host === 'goo.gl' || host === 'g.co';
  return isGoogle ? { ok: true, link: url.href, site: 'google', direct: false } : null;
}

export function parseReviewLink(input: string): LinkResult {
  const text = input.trim();
  if (!text) return { ok: false, error: 'Paste your review link first.' };

  // People paste whole messages ("Review us here: https://..."), so pull out the link itself.
  const token = text.match(/https?:\/\/\S+/i)?.[0] ?? (/\s/.test(text) ? '' : text);
  if (!token) return { ok: false, error: NOT_A_LINK };

  if (looksLikePlaceId(token)) return { ok: true, link: writeReviewUrl(token), site: 'google', direct: true };

  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(token) ? token : `https://${token}`);
  } catch {
    return { ok: false, error: NOT_A_LINK };
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return { ok: false, error: 'That doesn’t look like a web link. It should start with https://' };
  }
  url.protocol = 'https:';
  url.hash = '';
  url.hostname = url.hostname.replace(/^www\./, '');
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(url.hostname)) return { ok: false, error: NOT_A_LINK };
  [...url.searchParams.keys()].filter((key) => key.startsWith('utm_')).forEach((key) => url.searchParams.delete(key));

  const result: LinkResult = googleLink(url) ?? {
    ok: true,
    link: url.href,
    site: SITE_HOSTS.find(([, pattern]) => pattern.test(url.hostname))?.[0] ?? 'other',
    direct: true,
  };
  if (result.ok && result.link.length > MAX_LINK) {
    return { ok: false, error: 'That link is too long to fit in a QR code. Use the short one from Get more reviews.' };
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
  visit: string;
  person: string;
  business: string;
  owner: string;
}

export const cardHeadline = (w: AskWords) => `Loved your ${w.visit}?`;
export const CARD_LINE = 'A quick review helps a lot.';

export function askMessage(w: AskWords, link: string) {
  const at = w.business ? ` with ${w.business}` : '';
  const sign = w.owner ? `\n\nThanks so much,\n${w.owner}` : '\n\nThanks so much!';
  return {
    subject: w.business ? `A quick favor from ${w.business}` : 'A quick favor',
    body:
      `Hi! Thanks again for your ${w.visit}${at}. If you were happy with it, would you leave a quick review? ` +
      `It takes a minute and really helps a small business like mine.\n\n${link}${sign}`,
  };
}
