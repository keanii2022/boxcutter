export function cleanText(text: string): string {
  return text
    .normalize('NFKC')
    // Zero-width and soft-hyphen characters can split a word or link so it slips past the checks.
    .replace(/[​-‍⁠﻿­]/g, '')
    .replace(/[‘’]/g, "'")
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const SHORTENER_HOSTS = new Set([
  'bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'ow.ly', 'is.gd', 'buff.ly', 'rebrand.ly', 'cutt.ly',
  'shorturl.at', 'rb.gy', 'tiny.cc', 'lnkd.in', 't.ly', 's.id', 'short.io', 'bl.ink', 'v.gd', 'qr.ae',
]);

// File names in a sentence ("see menu.pdf") look like domains; none of these are real top-level domains.
const FILE_EXTENSIONS = new Set(['pdf', 'png', 'jpg', 'jpeg', 'gif', 'heic', 'webp', 'doc', 'docx', 'txt', 'csv', 'xls', 'xlsx', 'ppt', 'pptx']);

const HIDDEN_DOT = /\s*(?:\[\.\]|\(\.\)|\{\.\}|\[dot\]|\(dot\))\s*|\s+dot\s+(?=(?:com|net|org|io|co|ly|me|us|info|biz|app|link|site|example)\b)/g;
const SCHEME_URL = /\b(?:https?|ftp):\/\/[^\s<>"']+/g;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const BARE_DOMAIN = /(?<![\w@.-])((?:[a-z0-9-]+\.)+([a-z]{2,}))(?![\w-])/g;

export interface FoundLink {
  host: string;
  shortener: boolean;
}

function hostOf(entry: string): string {
  return cleanText(entry).replace(/^[a-z]+:\/\//, '').split(/[/:?#]/)[0].replace(/^www\./, '');
}

function toLink(host: string): FoundLink {
  const bare = host.replace(/^www\./, '').replace(/\.$/, '');
  return { host: bare, shortener: SHORTENER_HOSTS.has(bare) };
}

export function findLinks(body: string): FoundLink[] {
  let text = cleanText(body).replace(HIDDEN_DOT, '.');
  const links: FoundLink[] = [];

  for (const match of text.match(SCHEME_URL) ?? []) {
    let host: string;
    try {
      host = new URL(match).hostname;
    } catch {
      host = hostOf(match);
    }
    links.push(toLink(host));
  }
  text = text.replace(SCHEME_URL, ' ').replace(EMAIL, ' ');

  for (const match of text.matchAll(BARE_DOMAIN)) {
    if (FILE_EXTENSIONS.has(match[2])) continue;
    links.push(toLink(match[1]));
  }
  return links;
}

export function isApprovedHost(host: string, approvedLinks: readonly string[]): boolean {
  return approvedLinks.some((entry) => {
    const approved = hostOf(entry);
    return approved !== '' && (host === approved || host.endsWith(`.${approved}`));
  });
}

export function unapprovedAttachments(attachments: readonly string[], approvedAttachments: readonly string[]): string[] {
  const approved = new Set(approvedAttachments.map(cleanText));
  return attachments.filter((attachment) => !approved.has(cleanText(attachment)));
}

export type ClaimKind = 'price' | 'discount' | 'refund' | 'promise' | 'legal' | 'medical' | 'allergy';

const NUMBER =
  '(?:\\d|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand' +
  '|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien|ciento|mil)';

const CLAIM_PATTERNS: [ClaimKind, RegExp][] = [
  ['price', /[$€£¢]/],
  ['price', /\b(?:usd|dollars?|bucks?|pesos?|d[oó]lares?|euros?|cents?|centavos?)\b|\d\s*grand\b/],
  ['price', new RegExp(`\\b(?:costs?|price[sd]?|pricing|charges?|fees?|precios?|cuesta|cuestan|cobra|cobramos|tarifas?)\\b[^.!?]{0,30}?\\b${NUMBER}`)],
  ['price', /\d\s*(?:each|apiece|flat|(?:an?|per|por|cada|la|el)\s+(?:hour|hr|visit|job|month|week|day|person|head|hora|visita|trabajo|mes|semana|d[ií]a|persona))\b/],
  ['discount', /\d\s*%|\bpercent\b|\bpor ?ciento\b|\b\d+ off\b|\bhalf off\b|\bbogo\b|\b(?:two|2)[ -]for[ -](?:one|1)\b|\bon the house\b|\bno charge\b|\bcomplimentary\b/],
  ['discount', /\b(?:discount\w*|coupons?|promo\w*|on sale|sale price|descuentos?|cup[oó]n|ofertas?|rebajas?|gratis|sin costo|promoci[oó]n)\b/],
  ['discount', /\b(?:waiv\w*|sin cargo|no (?:te|le|les) cobr\w*)\b/],
  ['discount', /(?<!feel )\bfree\b(?! to\b| time\b)/],
  ['refund', /\b(?:refund\w*|money back|reimburs\w*|reembols\w*|devoluci[oó]n|devolver\w* (?:el|su|tu) dinero)\b/],
  ['promise', /\b(?:guarantee\w*|promis\w*|warrant(?:y|ies|ied)|i assure|we assure|risk[ -]free|garant\w*|promet\w*|te aseguro|le aseguro|aseguramos)\b/],
  ['promise', /\b(?:(?:it's|is|are|totally|perfectly|completely) safe|harmless|non-?toxic|es seguro|no es t[oó]xic\w*)\b/],
  ['legal', /\b(?:legal\w*|lawsuit\w*|sued|suing|liab\w*|attorney\w*|lawyer\w*|court|licensed|insured|bonded|certified|compliant|abogad\w*|demanda\w*|licenciad\w*|asegurad\w*|certificad\w*)\b/],
  ['legal', /\b(?:sue (?:them|him|her|you|us|the|over)|up to code|pass(?:es|ed)? inspection|a c[oó]digo|pasa(?:r[aá])? la inspecci[oó]n)\b/],
  ['medical', /\b(?:cures?|cured|heal(?:s|ed|ing)?|treats?|treatment|treating|diagnos\w*|medical\w*|clinical\w*|therap\w*|prescri\w*|fda|doctors?|symptoms?|pain relief|relieves?)\b/],
  ['medical', /\b(?:cura|curar|curan|sana|m[eé]dic\w*|tratamiento|terapia|receta|s[ií]ntomas?)\b/],
  ['medical', /\b(?:pregnan\w*|acne|eczema|psoriasis|rash(?:es)?|infection\w*|hair loss|food poisoning|sick|illness)\b|\b(?:acn[eé]|embaraz|infecci|intoxicaci|enferm)|ca[ií]da del (?:cabello|pelo)/],
  ['allergy', /\b(?:allerg\w*|hypoallergenic|gluten|celiac|peanuts?|nuts?|dairy|lactose|shellfish|(?:soy|egg|allergen|fragrance|paraben|sulfate)[- ]free|al[eé]rg\w*|cel[ií]ac\w*|l[aá]cteos|lactosa|mariscos|nueces|cacahuates?)\b|\bmaní(?![a-zá-úñ])/],
];

export function findClaims(body: string, approvedStatements: readonly string[]): ClaimKind[] {
  let text = cleanText(body);
  for (const statement of approvedStatements) {
    const approved = cleanText(statement).replace(/[.!?]+$/, '');
    if (approved === '') continue;
    // Whole statement only: an approved "$85" must not also clear "$850" or "$85.50".
    const whole = new RegExp(`(?<![\\w$])${approved.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w%]|[.,]\\d)`, 'g');
    text = text.replace(whole, ' ');
  }
  const kinds = CLAIM_PATTERNS.filter(([, pattern]) => pattern.test(text)).map(([kind]) => kind);
  return [...new Set(kinds)];
}
