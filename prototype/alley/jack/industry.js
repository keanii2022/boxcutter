// Jack's first reply when a visitor says what they run (outreach sends owners to "Talk to Jack").
// Kept free of browser globals so node can test it; mock-brain.js picks the language.

// Lowercase and drop accents but keep ñ, so "salón" and "salon" match while "uñas" stays apart
// from "unas" ("unas pocas" means "a few").
const plain = (text) => text.toLowerCase().normalize('NFD').replace(/[̀-̂̄-ͯ]/g, '').normalize('NFC');

// [trade, strong words, weak words]. Weak words also come up outside the trade (a carpenter's nails,
// someone's hair), so they only count when no strong word names a trade.
const TRADES = [
  ['homeServices', /\b(clean\w*|limpi\w*|maids?|janitor\w*|housekeep\w*|plumb\w*|plomer\w*|hvac|heating|air condition\w*|a\/c|aire acondicionado|calefaccion|electric\w*|handym[ae]n|contractors?|contratistas?|roof\w*|techador\w*|techos?|landscap\w*|jardiner\w*|pest control|plagas|painters?|pintor\w*|carpet\w*|carpent\w*|carpinter\w*)\b/g, null],
  ['beauty', /\b(salons?|barber\w*|peluquer\w*|estetica|estilistas?|stylists?|(hago|pongo|salon de) unas|manicur\w*|pedicur\w*|lash\w*|pestañas|cejas|spa|depila\w*|makeup|maquilla\w*|beauty|belleza)\b/g, /\b(hair\w*|nails?|uñas|brows?|wax\w*)\b/g],
  ['food', /\b(restaurants?|restaurante\w*|cafes?|cafeteria|coffee ?(shop|cart|truck|house)|taqueria|tacos?|pizz\w*|bakery|bakeries|panaderia|pasteleria|food ?trucks?|lonchera|catering|banquetes?|diner|bar(?! (exam|association|admission|license))|bistro|deli|comida|fonda|pupuseria|food|brewery|cerveceria|boba)\b/g, null],
];

// "My wife runs a salon but I do roofing": each clause is judged on its own.
const CLAUSE_BREAK = /[,.;:!?¿¡]+|\b(?:but|and|though|although|while|pero|y|aunque|mientras)\b/;
// A clause about someone else's business, not the visitor's.
const SOMEONE_ELSE = /\b(my|mi|our|nuestr[oa]) (wife|husband|partner|girlfriend|boyfriend|mom|mother|dad|father|sister|brother|son|daughter|friend|cousin|aunt|uncle|neighbou?r|boss|esposa|esposo|mujer|marido|pareja|novi[ao]|mama|madre|papa|padre|herman[ao]|hij[ao]|amig[ao]|prim[ao]|tia|tio|vecin[ao]|jef[ae])\b/;
// "I'm not a salon", "no soy un salón": a trade word up to two words after a negation. "no-shows" is not one.
const NEGATED = /\b(not|isn'?t|aren'?t|never|no|ni|nunca)\s+(\S+\s+){0,2}$/;

// "I run a small photography business", "tengo un negocio de fotografía": a business, just not one of the three.
const OTHER_BUSINESS = /\b(i (run|own|have|manage|started)|we (run|own|have)|my|our|tengo|mi|nuestr[oa]|somos|soy dueñ[oa] de) (an? |una? |la |el |small |little |pequeñ[oa] )?([\w'-]+ ){0,3}(business|shop|company|store|studio|practice|firm|office|agency|gym|clinic|negocio|empresa|tienda|taller|despacho|consultorio|estudio|agencia|clinica|gimnasio)\b/;

const mentions = (clause, words) =>
  [...clause.matchAll(words)].some((m) => !NEGATED.test(clause.slice(0, m.index)));

// One trade named: that trade. Two or more: unclear, so the other-trade reply. None: null.
function pickTrade(clauses) {
  for (const strength of [1, 2]) {
    const named = TRADES.filter((t) => t[strength] && clauses.some((clause) => mentions(clause, t[strength])));
    if (named.length === 1) return named[0][0];
    if (named.length > 1) return 'other';
  }
  return null;
}

// 'homeServices' | 'beauty' | 'food' | 'other' | null (no business named).
export function detectTrade(text) {
  const words = plain(text);
  const clauses = words.split(CLAUSE_BREAK);
  const trade = pickTrade(clauses.filter((c) => !SOMEONE_ELSE.test(c))) ?? pickTrade(clauses.filter((c) => SOMEONE_ELSE.test(c)));
  if (trade) return trade;
  return OTHER_BUSINESS.test(words) ? 'other' : null;
}

const REPLIES = {
  en: {
    homeServices: "Got it. You can't grab your phone on a job, so I'd answer the texts and estimate requests that come in meanwhile, follow up on quotes that went quiet, and ask happy customers for reviews. Jacques can pick up the calls too. Which of those eats more of your week?",
    beauty: "Nice. I'd answer the DMs asking about prices and openings, follow up on no-shows, and nudge regulars when it's time to rebook. What's costing you more right now, the no-shows or the DMs?",
    food: "Nice. I'd answer the \"are you open?\" messages and the catering and party requests, and ask happy customers for reviews so your Google listing stays fresh. Which of those slips through the cracks most?",
    other: "Got it. I work with all kinds of local businesses. Mostly I find you new customers, answer the texts and DMs, and follow up so work doesn't go quiet. What eats most of your day right now?",
  },
  es: {
    homeServices: 'Entendido. En pleno trabajo no puedes agarrar el teléfono, así que yo contestaría los mensajes y pedidos de presupuesto que lleguen mientras, le daría seguimiento a las cotizaciones que se quedaron calladas y les pediría reseñas a los clientes contentos. Jacques también puede contestar las llamadas. ¿Cuál de esas te quita más tiempo?',
    beauty: 'Qué bien. Yo contestaría los DMs que preguntan precios y horarios, le daría seguimiento a los que no llegan a su cita y les avisaría a tus clientes de siempre cuando les toca volver. ¿Qué te pesa más ahorita, las citas perdidas o los DMs?',
    food: 'Qué bien. Yo contestaría los mensajes de "¿están abiertos?" y los pedidos de banquetes y fiestas, y les pediría reseñas a los clientes contentos para que tu perfil de Google se vea al día. ¿Cuál de esas se te escapa más?',
    other: 'Entendido. Trabajo con todo tipo de negocios locales. Más que nada te consigo clientes nuevos, contesto los mensajes y DMs, y doy seguimiento para que el trabajo no se enfríe. ¿Qué es lo que más tiempo te quita ahorita?',
  },
};

export const industryReply = (trade, lang) => (REPLIES[lang] ?? REPLIES.en)[trade];
