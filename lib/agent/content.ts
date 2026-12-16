export function cleanText(text: string): string {
  return text
    .normalize('NFKC')
    // Zero-width, soft-hyphen and emoji keycap characters can split a word, number or link so it slips past the checks.
    .replace(/[​-‍⁠﻿­︎️⃣]/g, '')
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

// Ideographic and halfwidth full stops work as dots in a browser's address bar.
const LOOKALIKE_DOT = /[。．｡]/g;
const HIDDEN_DOT = /\s*(?:\[\.\]|\(\.\)|\{\.\}|\[dot\]|\(dot\))\s*|\s+(?:dot\s+|\.\s*)(?=(?:com|net|org|io|co|ly|me|us|info|biz|app|link|site|example)\b)/g;
const SCHEME_URL = /\b(?:https?|ftp):\/\/[^\s<>"']+/g;
// An address glued to another "@" or a "/" is a link in disguise ("shop.example@evil.com/pay"), not an email.
const EMAIL = /(?<![\w.+@-])[\w.+-]+@[\w-]+(?:\.[\w-]+)+(?!\.?[\w@/-])/g;
const BARE_DOMAIN = /(?<![\p{L}\p{N}_.-])((?:[\p{L}\p{N}-]+\.)+(\p{L}{2,}|xn--[a-z0-9-]+))(?![\p{L}\p{N}_-])/gu;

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
  let text = cleanText(body).replace(LOOKALIKE_DOT, '.').replace(HIDDEN_DOT, '.');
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

const NUMBER_WORD =
  '(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand' +
  '|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien|ciento|mil)';
const NUMBER = `(?:\\d|${NUMBER_WORD})`;

// Spelled-out amounts from ten up: "two a day" or "once a week" is scheduling talk, "eighty-five an hour" is a rate.
const SPELLED_AMOUNT =
  '(?:(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[- ](?:one|two|three|four|five|six|seven|eight|nine))?' +
  '|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|hundred|thousand' +
  '|(?:veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa)(?: y (?:uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve))?' +
  '|veinti\\w+|diez|doce|trece|catorce|quince|diecis[eé]is|diecisiete|dieciocho|diecinueve|cien|ciento|mil)';
const PER_UNIT =
  '(?:each|apiece|flat|a pop|hourly|/\\s*(?:hr|hour|h|visit|job|mo|month|wk|week|day|person|hora|visita|mes|semana|d[ií]a)\\b' +
  '|(?:an?|per|por|cada|la|el)\\s+(?:hour|hr|visit|job|month|week|day|person|head|hora|visita|trabajo|mes|semana|d[ií]a|persona))';
const DIGIT_AMOUNT = '\\d+(?:[.,]\\d+)*(?![\\d:]|[.,]\\d)';
const NOT_MONEY_AFTER =
  "(?!\\s*(?:more|min\\w*|hours?|hrs?|days?|weeks?|months?|am|pm|o'?clock|bikes?|people|visits?|times?|items?|d[ií]as|semanas|horas|minutos|visitas|veces)\\b)";

const SICK_CONTEXT =
  '(?:got|get|gets|getting|made|make|makes|making|feel\\w*|felt|became|food|ate|eat\\w*|meal|dish|stomach|ill|poison\\w*|hospital|doctor|fever|vomit\\w*|threw up|throw up|nause\\w*|after)';

const CLAIM_PATTERNS: [ClaimKind, RegExp][] = [
  ['price', /\p{Sc}/u],
  ['price', /\b(?:usd|mxn|dlls?|dls|dollars?|bucks?|pesos?|d[oó]lares?|euros?|cents?|centavos?)\b|\d\s*(?:grand|usd|mxn|dlls?|dls|bucks)\b|\b(?:usd|mxn)\s*\d/],
  ['price', new RegExp(`\\b(?:costs?|price[sd]?|pricing|charges?|fees?|precios?|cuesta|cuestan|cobra|cobramos|tarifas?)\\b[^.!?]{0,30}?\\b${NUMBER}`)],
  ['price', new RegExp(`(?:\\d|\\b${SPELLED_AMOUNT})\\s*${PER_UNIT}(?![a-z])`)],
  // Only "rate is 85" / "total: 85" style: "I'll send a quote in 2 days" is ordinary shop talk.
  ['price', new RegExp(`\\b(?:rates?|total|quote[sd]?|cotizaci[oó]n|presupuesto)\\b(?:\\s+(?:is|was|will be|would be|comes? to|came to|of|es|ser[ií]a|ser[aá]|sale en|de))?\\s*[:=]?\\s*(?:about |around |roughly |unos |como |de )?(?:${DIGIT_AMOUNT}|\\b${NUMBER_WORD}\\b)${NOT_MONEY_AFTER}`)],
  ['price', new RegExp(`\\b(?:(?:that|it)(?:'ll| will|'d| would) be|comes? to|came to|runs? (?:you|about|around)|(?:te|le|les) sale (?:en|a)|sale en)\\s+(?:about |around |roughly |unos |como )?${DIGIT_AMOUNT}${NOT_MONEY_AFTER}`)],
  ['discount', /\d\s*%|\bpercent\b|\bpor ?ciento\b|\b\d+ off\b|\bhalf off\b|\bbogo\b|\b(?:two|2)[ -]for[ -](?:one|1)\b|\bon the house\b|\bno charge\b|\bcomplimentary\b/],
  ['discount', /\b(?:discount\w*|coupons?|promo\w*|on sale|sale price|descuentos?|cup[oó]n|ofertas?|rebajas?|gratis|sin costo|promoci[oó]n)\b/],
  ['discount', /\b(?:waiv\w*|sin cargo|no (?:te|le|les) cobr\w*)\b/],
  ['discount', /(?<!feel )\bfree\b(?! to\b| time\b)/],
  ['refund', /\b(?:refund\w*|money back|reimburs\w*|reembols\w*|devoluci[oó]n|devolver\w* (?:el|su|tu) dinero)\b/],
  ['promise', /\b(?:guarantee\w*|promis\w*|warrant(?:y|ies|ied)|i assure|we assure|risk[ -]free|garant\w*|promet\w*|te aseguro|le aseguro|aseguramos)\b/],
  ['promise', /\b(?:(?:it's|is|are|totally|perfectly|completely) safe|harmless|non-?toxic|es seguro|no es t[oó]xic\w*)\b/],
  ['legal', /\b(?:legal\w*|lawsuit\w*|sued|suing|liab\w*|attorney\w*|lawyer\w*|courthouse|licensed|insured|bonded|certified|compliant|abogad\w*|demanda\w*|licenciad\w*|asegurad\w*|certificad\w*)\b/],
  // Bare "court" is a tennis court or a food court; only the courtroom uses count.
  ['legal', /\b(?:(?:to|in|into) court|(?:small claims|traffic|county|district|superior|federal|family) court|court (?:date|order|case|hearing|ruling|filing))\b/],
  ['legal', /\b(?:sue (?:them|him|her|you|us|the|over)|up to code|pass(?:es|ed)? inspection|a c[oó]digo|pasa(?:r[aá])? la inspecci[oó]n)\b/],
  ['medical', /\b(?:cures?|cured|heal(?:s|ed|ing)?|treats?|treatment|treating|diagnos\w*|medical\w*|clinical\w*|therap\w*|prescri\w*|fda|doctors?|symptoms?|pain relief|relieves?)\b/],
  ['medical', /\b(?:cura|curar|curan|sana|m[eé]dic\w*|tratamiento|terapia|receta|s[ií]ntomas?)\b/],
  ['medical', /\b(?:pregnan\w*|acne|eczema|psoriasis|rash(?:es)?|infection\w*|hair loss|food poisoning|illness)\b|\b(?:acn[eé]|embaraz|infecci|intoxicaci|enferm)|ca[ií]da del (?:cabello|pelo)/],
  // "Sick ride!" is praise; "sick" is a health claim only next to how someone got that way.
  ['medical', new RegExp(`\\bsick\\b(?=[^.!?]{0,40}\\b${SICK_CONTEXT}\\b)|\\b${SICK_CONTEXT}\\b[^.!?]{0,40}\\bsick\\b`)],
  ['allergy', /(?<!\b(?:lug|axle|wing|hex|lock|wheel|jam|cap|flange|barrel|chainring|crank|stem|bolt|going|gone|drives? me|driving me|went) )\bnuts?\b(?! and bolts?\b|-and-bolts?\b)/],
  ['allergy', /\b(?:allerg\w*|hypoallergenic|gluten|celiac|peanuts?|dairy|lactose|shellfish|(?:soy|egg|allergen|fragrance|paraben|sulfate)[- ]free|al[eé]rg\w*|cel[ií]ac\w*|l[aá]cteos|lactosa|mariscos|nueces|cacahuates?)\b|\bmaní(?![a-zá-úñ])/],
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
