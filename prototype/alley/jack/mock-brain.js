// Jack without a key: a rules-based stand-in for the live chat. Same reply shape as the server
// ({ text, chips?, estimate?, book? }), same facts, same estimate math, so swapping in the live
// model changes how well he talks, not what he says. He understands English and Spanish, and every
// reply carries `say`, which rebuilds it in whichever language is showing, so switching language
// mid-chat retells his lines. Chips are string keys (strings.js).
import { MESSAGE_CAP, STARTER_MESSAGE_CAP } from './facts.js';
import { estimate, moneyRange } from './estimate.js';
import { t, currentLang } from '../i18n.js';
import { detectTrade, industryReply } from './industry.js';

// Business words (English or Spanish) → a kind key; strings.js has how Jack says it back.
const KINDS = [
  [/\b(plumb\w*|plomer\w*)/i, 'plumbing'], [/\b(electric\w*|el[eé]ctric\w*)/i, 'electrical'], [/\b(hvac|aire acondicionado|calefacci[oó]n)\b/i, 'hvac'],
  [/\b(contract\w*|construct\w*|trades?|contratist\w*|construcci[oó]n)\b/i, 'trades'], [/\b(roof\w*|tech(o|ador)\w*)/i, 'roofing'],
  [/\b(landscap\w*|jardin\w*)/i, 'landscaping'], [/\b(clean\w*|limpi\w*)/i, 'cleaning'], [/\b(dental|dentist\w*)\b/i, 'dental'],
  [/\b(clinic|cl[ií]nica|medical|m[eé]dic\w*|chiro\w*|vet\w*)\b/i, 'clinic'], [/\b(salon|sal[oó]n|barber\w*|barb[eé]r\w*|spa|nails?|u[nñ]as)\b/i, 'salon'],
  [/\b(propert\w*|propiedad\w*)/i, 'property'], [/\b(restaurant\w*|cafe|caf[eé]|taquer[ií]a)\b/i, 'restaurant'],
  [/\b(garage|auto|mechanic|mec[aá]nic\w*|taller)\b/i, 'auto'], [/\b(vending|m[aá]quinas expendedoras)\b/i, 'vending'], [/\b(scaffold\w*|andamio\w*)/i, 'scaffolding'],
  [/\b(moving|movers|mudanza\w*)\b/i, 'moving'], [/\b(pest|plagas?)\b/i, 'pest'], [/\b(locksmith|cerrajer\w*)\b/i, 'locksmith'],
  [/\b(law|legal|abogad\w*)\b/i, 'law'], [/\b(account\w*|contad\w*|contable)/i, 'accounting'], [/\b(shop|store|retail|tienda)\b/i, 'shop'],
  [/\b(office|oficina)\b/i, 'office'],
];

// What they need most → what Jack leads with, so he talks about their problem, not his pitch.
// Growth goes first: "more customers" also mentions leads, which would otherwise read as follow-ups.
const TOPICS = [
  { id: 'growth', test: /\b(more (customers|clients|work|jobs|sales|business)|new (customers|clients)|get (customers|clients)|find (customers|clients)|grow\w*|marketing|outreach|advertis\w*|ads|sales|slow (season|month|week)|m[aá]s (clientes|trabajo|ventas)|clientes nuevos|crecer|publicidad|anuncios|ventas)\b/i },
  { id: 'calls', test: /\b(miss\w*|calls?|phones?|voicemail|answer\w*|llamad\w*|tel[eé]fono\w*|perdid\w*|contest\w*)\b/i },
  { id: 'scheduling', test: /\b(schedul\w*|book\w*|appointment\w*|calendar|no.?show\w*|reminder\w*|agenda\w*|citas?|calendario|recordatorio\w*)\b/i },
  { id: 'followups', test: /\b(follow\w*|chas\w*|leads?|seguimiento|clientes interesados)\b/i },
  { id: 'paperwork', test: /\b(invoic\w*|proposal\w*|quot\w*|estimat\w*|paper\w*|admin|forms?|intake|bill\w*|payments?|emails?|factur\w*|propuesta\w*|cotizaci\w*|papeleo|formulario\w*|cobr\w*|pagos?|correos?)\b/i },
];

const INTENTS = [
  { id: 'human', test: /\b(real person|human|robot|bot|are you (a )?(real|person|ai)|is this (an? )?(ai|bot|person)|ai|persona real|humano|eres (una )?persona|eres real|inteligencia artificial|\bia\b)\b/i },
  { id: 'book', test: /\b(book a call|book (a )?time|schedule a call|call me|talk to (someone|keani|a person)|meeting|set up a call|let'?s talk|sign me up|get started|agendar|agend(a|e)mos|una llamada|ll[aá]mame|hablar con (keani|alguien)|reuni[oó]n|empezar)\b/i },
  // "What if I don't like him?" and "What do I have to do?" each get their own straight answer.
  { id: 'risk', test: /\b(worr\w*|risk\w*|scam|trust|guarantee\w*|refund\w*|money back|don'?t like|what if|locked in|contract|commit\w*|preocup\w*|riesgo\w*|estafa|confiar|garant\w*|reembols\w*|devoluci\w*|no me gusta|contrato|compromiso)\b/i },
  { id: 'effort', test: /\b(what do i (have|need) to do|what would i (have|need) to do|how much (work|time) (is it )?(for|on) me|my part|on my end|do i have to|qu[eé] tengo que hacer|qu[eé] hago yo|mi parte)\b/i },
  { id: 'save', test: /\b(save|saving|savings|worth it|roi|pay for itself|make (me )?money|recover|lose|losing|ahorr\w*|vale la pena|recuperar|perder|pierdo)\b/i },
  { id: 'price', test: /\b(price|pricing|cost|costs|how much|charge|fee|monthly|per month|plans?|setup|afford|budget|expensive|cheap|rough number|numbers?|estimate|precios?|cu[aá]nto|costo|cuesta|cobras?|mensual|al mes|presupuesto|caro|barato|n[uú]mero aproximado|planes)\b/i },
  { id: 'how', test: /\b(how (does|do|would|will) (it|this|that|jack|jacques|he|i|you)|how would i use|use you|set ?up process|what happens|onboard\w*|day to day|work with|c[oó]mo (funcionar[ií]a|funciona|te usar[ií]a|ser[ií]a)|d[ií]a a d[ií]a)\b/i },
  { id: 'what', test: /\b(what (else )?(can|does|do) (you|jack|he)|what do you do|services|help with|capab\w*|features?|handle|qu[eé] (m[aá]s )?(puedes|haces|hace)|servicios|ayudar con)\b/i },
  { id: 'who', test: /\b(who (is|are|made|built)|keani|boxcutter|about you|qui[eé]n (eres|es|hizo))\b/i },
  { id: 'no', test: /^\s*(no|nah|nope|not (yet|now|really)|maybe later|later|no thanks|todav[ií]a no|ahorita no|luego|despu[eé]s|no gracias)\b/i },
  { id: 'yes', test: /^\s*(yes|yeah|yep|sure|ok(ay)?|sounds good|let'?s do it|please|s[ií]|claro|va|dale|[oó]rale|por favor|me parece)\b/i },
  { id: 'thanks', test: /^\s*(thanks|thank you|ty|cool|got it|nice|great|awesome|gracias|perfecto|qu[eé] bien|excelente|genial)\b/i },
];

// Words that mean the visitor is describing a bottleneck, not wandering off topic.
const BUSYWORK = /\b(calls?|phones?|voicemail|schedul\w*|book\w*|appointment\w*|invoic\w*|proposal\w*|bill\w*|pay\w*|follow\w*|quot\w*|estimat\w*|paper\w*|admin|emails?|text\w*|customers?|clients?|leads?|no.?show\w*|staff|hir\w*|busy|time|forms?|intake|reminder\w*|messages?|dispatch\w*|reviews?|miss\w*|llamad\w*|tel[eé]fono\w*|citas?|agenda\w*|factur\w*|propuesta\w*|seguimiento|cotizaci\w*|papeleo|correos?|mensajes?|clientes?|tiempo|personal|empleados?|rese[nñ]as?|recordatorio\w*)\b/i;
const NO_PHONE = /\b(text only|just text|no phone|mostly text|text\/email|email only|solo mensajes?|casi todo por mensaje|sin llamadas|solo correos?|por mensaje)\b/i;

// What the estimate needs, asked one at a time.
const ASKS = {
  callsPerDay: ['chip.under5', 'chip.about10', 'chip.20plus', 'chip.textOnly'],
  missedCallsPerWeek: ['chip.aFew', 'chip.about10', 'chip.20plus'],
  avgJobValue: ['chip.about100', 'chip.about300', 'chip.1000plus'],
  adminHoursPerWeek: ['chip.aFew', 'chip.about5', 'chip.10plus'],
};
const BUSINESS_CHIPS = ['chip.trades', 'chip.cleaning', 'chip.clinic', 'chip.salon'];
const PROBLEM_CHIPS = ['chip.moreCustomers', 'chip.keepingUp', 'chip.missedCalls'];

// For someone thinking about starting: what's held them back, and the lift Jack gives for each.
const BLOCKERS = [
  ['money', /\b(money|cash|afford|broke|cost|savings?|dinero|lana|pagar|costo)\b/i],
  ['time', /\b(time|busy|work all|full.?time|hours|kids|tiempo|ocupad\w*|trabajo todo)\b/i],
  ['where', /\b(where|how to start|don'?t know how|steps?|first|d[oó]nde|c[oó]mo empezar|no s[eé] c[oó]mo|primer)\b/i],
  ['nerve', /\b(nerve|scared|afraid|fear|confiden\w*|fail\w*|doubt|nervous|miedo|confianza|fracas\w*|duda\w*|nervios\w*)\b/i],
];
const BLOCKER_CHIPS = ['chip.money', 'chip.time', 'chip.whereStart', 'chip.nerve'];

// A reply whose text is built now and can be built again later in another language.
const line = (build, extra = {}) => ({ text: build(), say: build, ...extra });

export function createMockBrain() {
  const slots = {
    kind: null, trade: null, problem: null, topic: null,
    callsPerDay: null, missedCallsPerWeek: null, avgJobValue: null, adminHoursPerWeek: null, currentHelpMonthly: null, phone: null,
  };
  let waitingFor = null;
  let goal = null;
  let turns = 0;
  let offeredBooking = false;
  let pitched = false;
  let shownEstimate = false;
  let starting = false;
  let starterStep = 0;

  // How he names their business; takes the kind at the moment he said it, so a retold line matches.
  const business = (kind, forLang) => (kind ? t('jack.yourBiz', { kind: t(`kind.${kind}`, {}, forLang) }, forLang) : t('jack.aBiz', {}, forLang));

  // Every "how would it work" answer ends by pointing to a call with Keani, so the chip is there.
  function howLine(key) {
    offeredBooking = true;
    return line(() => t(key), { chips: ['chip.book', 'chip.notYet'] });
  }

  function reply(text) {
    turns += 1;
    if (starting) return starterReply(text);
    if (turns > MESSAGE_CAP) return line(() => t('jack.long'), { book: true });

    const answeredQuestion = fillSlots(text);
    const intent = INTENTS.find((candidate) => candidate.test.test(text))?.id ?? null;

    if (intent === 'human') return line(() => t('jack.human'), { chips: ['chip.book', 'chip.whatCan'] });
    if (intent === 'book' || (intent === 'yes' && offeredBooking)) return bookingReply();
    if (intent === 'no') {
      offeredBooking = false;
      waitingFor = null;
      return line(() => t('jack.noRush'), { chips: ['chip.howUse', 'chip.whatElse'] });
    }

    // An answer to the question Jack just asked keeps that thread going.
    if (answeredQuestion) return nextStepToward(goal ?? 'price');

    if (intent === 'save' || intent === 'price') {
      goal = intent;
      return nextStepToward(goal);
    }
    const kind = slots.kind;
    if (intent === 'what') {
      const knowsProblem = Boolean(slots.problem);
      return line(() => t('jack.what', { biz: business(kind), knowsProblem }), { chips: PROBLEM_CHIPS });
    }
    if (intent === 'risk') return howLine('how.risk');
    if (intent === 'effort') return howLine('how.effort');
    if (intent === 'how') {
      const wantsPhone = slots.phone === true || slots.topic?.id === 'calls';
      return howLine(wantsPhone ? 'how.jacques' : 'how.jack');
    }
    if (intent === 'who') return line(() => t('jack.who'));
    if (intent === 'thanks') return line(() => t('jack.thanks'), { chips: ['chip.rough', 'chip.book'] });

    if (!slots.problem && BUSYWORK.test(text)) return heardProblem(text);
    // "I run a salon" with no problem yet: lead with what he'd take off a plate in that trade.
    if (!slots.trade && !pitched) {
      const trade = detectTrade(text) ?? (slots.kind ? 'other' : null);
      if (trade) {
        slots.trade = trade;
        return line(() => industryReply(trade, currentLang()));
      }
    }
    if ((slots.kind || slots.trade) && !pitched) return pitch();
    if (intent === 'yes') return nextStepToward(goal ?? 'price');
    if (slots.problem && !slots.kind) return line(() => t('jack.whatKind'), { chips: BUSINESS_CHIPS });
    return line(() => t('jack.offTopic'), { chips: PROBLEM_CHIPS });
  }

  // Not running a business yet: warm, specific, one small step at a time, never pushy. It walks
  // what they're good at -> what's held them back -> a lift for that -> a no-pressure call.
  function starterReply(text) {
    if (turns > STARTER_MESSAGE_CAP) return line(() => t('start.long'), { book: true, summary: summary() });
    const intent = INTENTS.find((candidate) => candidate.test.test(text))?.id ?? null;
    if (intent === 'human') return line(() => t('jack.human'), { chips: ['chip.book'] });
    if (intent === 'book' || (intent === 'yes' && offeredBooking)) return bookingReply();
    if (intent === 'no' && offeredBooking) {
      offeredBooking = false;
      return line(() => t('start.noRush'), { chips: ['chip.howWork'] });
    }
    if (intent === 'how' || intent === 'what' || intent === 'price' || intent === 'effort') return howLine('how.start');
    starterStep += 1;
    if (starterStep === 1) return line(() => t('start.heard'), { chips: ['chip.friendsAsk', 'chip.years', 'chip.justIdea'] });
    if (starterStep === 2) return line(() => t('start.blocker'), { chips: BLOCKER_CHIPS });
    if (starterStep === 3) {
      const blocker = BLOCKERS.find(([, test]) => test.test(text))?.[0] ?? 'nerve';
      slots.problem = t(`chip.${blocker === 'where' ? 'whereStart' : blocker}`, {}, 'en');
      return line(() => t(`start.${blocker}`) + t('start.help'), { chips: ['chip.howWork', 'chip.book'] });
    }
    // Every few messages after that, a gentle nudge toward Keani; in between, keep them dreaming small.
    if (starterStep % 3 === 1) {
      offeredBooking = true;
      return line(() => t('start.ready'), { chips: ['chip.book', 'chip.notYet'] });
    }
    return line(() => t(starterStep % 3 === 2 ? 'start.firstVersion' : 'start.firstCustomer'));
  }

  function heardProblem(problem) {
    slots.problem = problem.trim().slice(0, 80);
    slots.topic = TOPICS.find((topic) => topic.test.test(problem)) ?? null;
    const echo = () => (slots.topic ? t(`topic.${slots.topic.id}.echo`) : t('jack.addsUp'));
    if (slots.kind) return pitch(echo);
    return line(() => t('jack.heard', { echo: echo() }), { chips: BUSINESS_CHIPS });
  }

  function pitch(lead = () => t('jack.gotIt')) {
    pitched = true;
    const { kind, topic } = slots;
    const say = () => t('jack.pitch', { lead: lead(), biz: business(kind), line: topic ? t(`topic.${topic.id}.pitch`) : t('jack.pitchDefault') });
    return line(say, { refers: ['kind', 'problem'], chips: ['chip.yesRough', 'chip.howUse'] });
  }

  function nextStepToward(target) {
    const paperwork = slots.topic?.id === 'paperwork';
    let needed = ['callsPerDay'];
    if (target === 'save') needed = paperwork ? ['callsPerDay', 'adminHoursPerWeek'] : ['callsPerDay', 'missedCallsPerWeek', 'avgJobValue'];
    // Finding customers doesn't hinge on the phone, so the price comes straight away.
    if (slots.topic?.id === 'growth') needed = [];
    if (slots.phone === false) needed = needed.filter((name) => name !== 'callsPerDay' && name !== 'missedCallsPerWeek' && name !== 'avgJobValue');
    const missing = needed.find((name) => slots[name] === null);
    if (missing) {
      waitingFor = missing;
      return line(() => t(`ask.${missing}`), { chips: ASKS[missing] });
    }
    waitingFor = null;
    const result = estimate(slots);
    const kind = slots.kind;
    const firstEstimate = !shownEstimate;
    const say = () => {
      const setup = `$${result.setupFrom.toLocaleString('en-US')}`;
      const role = t(`role.${result.planId}`);
      let text = result.custom
        ? t('jack.estimateCustom', { biz: business(kind), calls: result.maxCallsPerDay, monthly: moneyRange(result.monthly), setup })
        : t('jack.estimate', { biz: business(kind), plan: result.plan, role, monthly: moneyRange(result.monthly), yearly: moneyRange(result.yearlyMonthly), setup });
      if (!result.custom && !result.quietPhone) text += t(result.planId === 'jack' ? 'jack.altUp' : 'jack.altDown', { monthly: moneyRange(result.alternative.monthly) });
      if (result.founding) text += t('jack.founding', { setup: `$${result.founding.setup}`, monthly: `$${result.founding.monthly}` });
      if (result.nearCap) text += t('jack.nearCap', { calls: result.maxCallsPerDay });
      if (result.quietPhone) text += t('jack.quietPhone');
      if (result.recoveredMonthly) text += t('jack.winBack', { amount: moneyRange(result.recoveredMonthly) });
      else if (result.hoursBackMonthly) text += t('jack.hoursBack', { hours: result.hoursBackMonthly });
      if (firstEstimate) text += t('jack.confirm');
      return text + t('jack.grabTime');
    };
    shownEstimate = true;
    goal = null;
    offeredBooking = true;
    const chips = target === 'save' ? ['chip.book', 'chip.notYet'] : ['chip.book', 'chip.save'];
    const refers = ['callsPerDay', 'missedCallsPerWeek', 'avgJobValue', 'adminHoursPerWeek'].filter((name) => slots[name] !== null);
    return line(say, { estimate: result, chips, refers });
  }

  function bookingReply() {
    offeredBooking = false;
    return line(() => t('jack.letsDoIt'), { book: true, summary: summary() });
  }

  // Returns true when the message answered the question Jack was waiting on.
  function fillSlots(text) {
    const kind = KINDS.find(([test]) => test.test(text));
    if (kind && !slots.kind) slots.kind = kind[1];
    if (NO_PHONE.test(text)) {
      slots.phone = false;
      if (waitingFor === 'callsPerDay') return true;
    }
    if (!waitingFor) return false;
    const amount = parseAmount(text);
    if (amount === null) return false;
    slots[waitingFor] = amount;
    return true;
  }

  // For Keani (Calendly and the plan email), always in English.
  function summary() {
    const lead = starting ? t('who.starting', {}, 'en') : slots.kind && t(`kind.${slots.kind}`, {}, 'en');
    return [lead, slots.problem].filter(Boolean).join(' · ') || t('jack.wantsToTalk', {}, 'en');
  }

  return {
    reply,
    startingOut() { starting = true; },
    // The card's quick answer arrives as the first message; it's the problem, not a question.
    seedProblem(problem) {
      turns += 1;
      return heardProblem(problem);
    },
    get summary() { return summary(); },
    get slots() { return { ...slots }; },
    // A reload brings back what the visitor already told him (the topic holds a regex, so it stays behind).
    restore(saved = {}) {
      for (const key of Object.keys(slots)) if (key !== 'topic' && key in saved) slots[key] = saved[key];
    },
  };
}

// "about 10", "20+", "$1,000+", "a few", "under 5", "unas pocas", "300 dólares" → a number.
function parseAmount(text) {
  const lower = text.toLowerCase().replace(/,/g, '');
  const number = lower.match(/(\d+(?:\.\d+)?)\s*(k)?/);
  if (number) return Number(number[1]) * (number[2] ? 1000 : 1);
  if (/\b(a (few|couple)|unas? pocas?|unos? pocos?|pocas?|pocos?|un par)\b/.test(lower)) return 3;
  if (/\b(dozen|docena)\b/.test(lower)) return 12;
  if (/\b(none|zero|never|ninguna?o?|cero|nunca)\b/.test(lower)) return 0;
  return null;
}
