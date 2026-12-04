// Jack without a key: a rules-based stand-in for the live chat. Same reply shape as the server
// ({ text, chips?, estimate?, book? }), same facts, same estimate math, so swapping in the live
// model changes how well he talks, not what he says.
import { BUILT_FOR, SETUP_FROM, MESSAGE_CAP, LONG_CHAT_LINE } from './facts.js';
import { estimate, moneyRange } from './estimate.js';

// Business words → how Jack says them back ("your cleaning business", not "a cleaning shop").
const KINDS = [
  [/\bplumb\w*/i, 'plumbing business'], [/\belectric\w*/i, 'electrical business'], [/\bhvac\b/i, 'HVAC business'],
  [/\b(contract\w*|construct\w*|trades?)\b/i, 'trades business'], [/\broof\w*/i, 'roofing business'],
  [/\blandscap\w*/i, 'landscaping business'], [/\bclean\w*/i, 'cleaning business'], [/\b(dental|dentist)\b/i, 'dental office'],
  [/\b(clinic|medical|chiro\w*|vet)\b/i, 'clinic'], [/\b(salon|barber\w*|spa|nails?)\b/i, 'salon'],
  [/\bpropert\w*/i, 'property management business'], [/\b(restaurant|cafe)\b/i, 'restaurant'],
  [/\b(garage|auto|mechanic)\b/i, 'auto shop'], [/\bvending\b/i, 'vending business'], [/\bscaffold\w*/i, 'scaffolding business'],
  [/\b(moving|movers)\b/i, 'moving business'], [/\bpest\b/i, 'pest control business'], [/\blocksmith\b/i, 'locksmith business'],
  [/\b(law|legal)\b/i, 'law office'], [/\baccount\w*/i, 'accounting office'], [/\b(shop|store|retail)\b/i, 'shop'],
  [/\boffice\b/i, 'office'],
];

// What's slowing them down → what Jack leads with, so he talks about their problem, not his pitch.
const TOPICS = [
  { id: 'calls', test: /\b(miss\w*|calls?|phones?|voicemail|answer\w*)\b/i, echo: 'Missed calls are money walking out the door.', pitch: "I'd pick up every call, even at 9pm, get the details, and book the job" },
  { id: 'scheduling', test: /\b(schedul\w*|book\w*|appointment\w*|calendar|no.?show\w*|reminder\w*)\b/i, echo: 'Phone tag over appointments wears everybody out.', pitch: "I'd book appointments, send the reminders, and chase no-shows" },
  { id: 'followups', test: /\b(follow\w*|chas\w*|leads?)\b/i, echo: 'Open quotes nobody follows up on add up fast.', pitch: "I'd check back on every open quote and lead so nothing slips" },
  { id: 'paperwork', test: /\b(invoic\w*|proposal\w*|quot\w*|estimat\w*|paper\w*|admin|forms?|intake|bill\w*|payments?|emails?)\b/i, echo: 'Invoices and proposals eat whole evenings.', pitch: "I'd ask customers the right questions up front, draft the proposal from it, and send the invoice and the reminder when it's due" },
];

const INTENTS = [
  { id: 'human', test: /\b(real person|human|robot|bot|are you (a )?(real|person|ai)|is this (an? )?(ai|bot|person)|ai)\b/i },
  { id: 'book', test: /\b(book a call|book (a )?time|schedule a call|call me|talk to (someone|keani|a person)|meeting|set up a call|let'?s talk|sign me up|get started)\b/i },
  { id: 'save', test: /\b(save|saving|savings|worth it|roi|pay for itself|make (me )?money|recover|lose|losing)\b/i },
  { id: 'price', test: /\b(price|pricing|cost|costs|how much|charge|fee|monthly|per month|plans?|setup|afford|budget|expensive|cheap|rough number|numbers?|estimate)\b/i },
  { id: 'how', test: /\b(how (does|do|would|will) (it|this|jack|he|i)|how would i use|use you|set ?up process|what happens|onboard\w*|day to day|work with)\b/i },
  { id: 'what', test: /\b(what (else )?(can|does|do) (you|jack|he)|what do you do|services|help with|capab\w*|features?|handle)\b/i },
  { id: 'who', test: /\b(who (is|are|made|built)|keani|boxcutter|about you)\b/i },
  { id: 'no', test: /^\s*(no|nah|nope|not (yet|now|really)|maybe later|later|no thanks)\b/i },
  { id: 'yes', test: /^\s*(yes|yeah|yep|sure|ok(ay)?|sounds good|let'?s do it|please)\b/i },
  { id: 'thanks', test: /^\s*(thanks|thank you|ty|cool|got it|nice|great|awesome)\b/i },
];

// Words that mean the visitor is describing a bottleneck, not wandering off topic.
const BUSYWORK = /\b(calls?|phones?|voicemail|schedul\w*|book\w*|appointment\w*|invoic\w*|proposal\w*|bill\w*|pay\w*|follow\w*|quot\w*|estimat\w*|paper\w*|admin|emails?|text\w*|customers?|clients?|leads?|no.?show\w*|staff|hir\w*|busy|time|forms?|intake|reminder\w*|messages?|dispatch\w*|reviews?|miss\w*)\b/i;

// What the estimate needs, asked one at a time.
const ASKS = {
  callsPerDay: { question: 'Roughly how many calls do you get on a normal day?', chips: ['Under 5', 'About 10', '20+', 'Mostly text/email'] },
  missedCallsPerWeek: { question: 'How many of those go missed in a week, more or less?', chips: ['A few', 'About 10', '20+'] },
  avgJobValue: { question: "What's a typical job worth to you?", chips: ['About $100', 'About $300', '$1,000+'] },
  adminHoursPerWeek: { question: 'How many hours a week go into that kind of paperwork right now?', chips: ['A few', 'About 5', '10+'] },
};

export function createMockBrain() {
  const slots = {
    kind: null, problem: null, topic: null,
    callsPerDay: null, missedCallsPerWeek: null, avgJobValue: null, adminHoursPerWeek: null, currentHelpMonthly: null, phone: null,
  };
  let waitingFor = null;
  let goal = null;
  let turns = 0;
  let offeredBooking = false;
  let pitched = false;
  let shownEstimate = false;

  function reply(text) {
    turns += 1;
    if (turns > MESSAGE_CAP) return { text: LONG_CHAT_LINE, book: true };

    const answeredQuestion = fillSlots(text);
    const intent = INTENTS.find((candidate) => candidate.test.test(text))?.id ?? null;

    if (intent === 'human') {
      return { text: "No, I'm not a person. I'm the helper BoxCutter builds for businesses like yours. Keani is very real, though, and happy to talk it through.", chips: ['Book a call', 'What can you do?'] };
    }
    if (intent === 'book' || (intent === 'yes' && offeredBooking)) return bookingReply();
    if (intent === 'no') {
      offeredBooking = false;
      waitingFor = null;
      return { text: "No rush. Anything you want to know first, like how you'd actually use me day to day?", chips: ['How would I use you?', 'What else can you do?'] };
    }

    // An answer to the question Jack just asked keeps that thread going.
    if (answeredQuestion) return nextStepToward(goal ?? 'price');

    if (intent === 'save' || intent === 'price') {
      goal = intent;
      return nextStepToward(goal);
    }
    if (intent === 'what') {
      return { text: `For ${yourBusiness()}: picking up missed calls, booking and reminders, following up on open quotes, and the paperwork like invoices and intake forms. ${slots.problem ? 'Which one costs you the most time?' : "What's eating most of your day?"}`, chips: ['Missed calls', 'Scheduling', 'Invoices and proposals'] };
    }
    if (intent === 'how') {
      return { refers: ['problem'], text: `First you talk with Keani about what eats your day. Then Keani sets me up around your hours, your services, and the way you talk to customers, so there's nothing new to learn. After that I ${slots.topic?.id === 'paperwork' ? 'handle the proposals, invoices, and reminders' : 'answer, book, and follow up'} day and night, and you can switch me off anytime. Want a rough number for ${yourBusiness()}?`, chips: ['Rough number', 'Book a call'] };
    }
    if (intent === 'who') return { text: `BoxCutter is Keani's business, from San Francisco. Keani builds a helper like me around one business at a time, for ${BUILT_FOR}. What kind of business do you run?` };
    if (intent === 'thanks') return { text: 'Anytime. Want a rough monthly number, or a call with Keani?', chips: ['Rough number', 'Book a call'] };

    if (!slots.problem && BUSYWORK.test(text)) return heardProblem(text);
    if (slots.kind && !pitched) return pitch();
    if (intent === 'yes') return nextStepToward(goal ?? 'price');
    if (slots.problem && !slots.kind) return { text: 'What kind of business is it?', chips: ['Trades', 'Cleaning', 'Clinic', 'Salon'] };
    return { text: "I mostly know about the busywork side of running a business: phones, booking, follow-ups, and paperwork. What's slowing yours down?", chips: ['Missed calls', 'Scheduling', 'Invoices and proposals'] };
  }

  function heardProblem(problem) {
    slots.problem = problem.trim().slice(0, 80);
    slots.topic = TOPICS.find((topic) => topic.test.test(problem)) ?? null;
    const echo = slots.topic?.echo ?? 'Yeah, that one adds up.';
    if (slots.kind) return pitch(echo);
    return { text: `${echo} That's exactly the kind of busywork I take off your plate. What kind of business do you run?`, chips: ['Trades', 'Cleaning', 'Clinic', 'Salon'] };
  }

  function pitch(lead = 'Got it.') {
    pitched = true;
    const line = slots.topic?.pitch ?? "I'd take the phones, the booking, and the follow-ups off your plate";
    return { refers: ['kind', 'problem'], text: `${lead} For ${yourBusiness()}, ${line}. Want a rough idea of what that would cost and save you?`, chips: ['Yes, rough number', 'How would I use you?'] };
  }

  function nextStepToward(target) {
    const paperwork = slots.topic?.id === 'paperwork';
    let needed = ['callsPerDay'];
    if (target === 'save') needed = paperwork ? ['callsPerDay', 'adminHoursPerWeek'] : ['callsPerDay', 'missedCallsPerWeek', 'avgJobValue'];
    if (slots.phone === false) needed = needed.filter((name) => name !== 'callsPerDay' && name !== 'missedCallsPerWeek' && name !== 'avgJobValue');
    const missing = needed.find((name) => slots[name] === null);
    if (missing) {
      waitingFor = missing;
      return { text: ASKS[missing].question, chips: ASKS[missing].chips };
    }
    waitingFor = null;
    const result = estimate(slots);
    let text = `For ${yourBusiness()} that looks like the ${result.plan} plan: ${moneyRange(result.monthly)} a month (${moneyRange(result.yearlyMonthly)} a month if you pay for the year), plus a one-time setup from $${SETUP_FROM.toLocaleString('en-US')}.`;
    if (result.stepUp) text += ` If you get busier, ${result.stepUp.plan} is ${moneyRange(result.stepUp.monthly)}.`;
    if (result.recoveredMonthly) text += ` Catching the calls you miss could bring back roughly ${moneyRange(result.recoveredMonthly)} a month in work.`;
    else if (result.hoursBackMonthly) text += ` That's about ${result.hoursBackMonthly} hours a month of paperwork off your plate.`;
    text += shownEstimate ? '' : ' Keani confirms the real number on a call.';
    text += ' Want to grab a time?';
    shownEstimate = true;
    goal = null;
    offeredBooking = true;
    const chips = target === 'save' ? ['Book a call', 'Not yet'] : ['Book a call', 'What would I save?'];
    const refers = ['callsPerDay', 'missedCallsPerWeek', 'avgJobValue', 'adminHoursPerWeek'].filter((name) => slots[name] !== null);
    return { text, estimate: result, chips, refers };
  }

  function bookingReply() {
    offeredBooking = false;
    return { text: "Let's do it. Pick a time below, and Keani will have your plan ready so you don't have to repeat yourself.", book: true, summary: summary() };
  }

  // Returns true when the message answered the question Jack was waiting on.
  function fillSlots(text) {
    const kind = KINDS.find(([test]) => test.test(text));
    if (kind && !slots.kind) slots.kind = kind[1];
    if (/\b(text only|just text|no phone|mostly text|text\/email|email only)\b/i.test(text)) {
      slots.phone = false;
      if (waitingFor === 'callsPerDay') return true;
    }
    if (!waitingFor) return false;
    const amount = parseAmount(text);
    if (amount === null) return false;
    slots[waitingFor] = amount;
    return true;
  }

  function yourBusiness() {
    return slots.kind ? `your ${slots.kind}` : 'a business like yours';
  }

  function summary() {
    return [slots.kind, slots.problem].filter(Boolean).join(' · ') || 'Wants to talk about Jack';
  }

  return {
    reply,
    // The card's quick answer arrives as the first message; it's the problem, not a question.
    seedProblem(problem) {
      turns += 1;
      return heardProblem(problem);
    },
    get summary() { return summary(); },
    get slots() { return { ...slots }; },
  };
}

// "about 10", "20+", "$1,000+", "a few", "under 5", "300 bucks" → a number.
function parseAmount(text) {
  const lower = text.toLowerCase().replace(/,/g, '');
  const number = lower.match(/(\d+(?:\.\d+)?)\s*(k)?/);
  if (number) return Number(number[1]) * (number[2] ? 1000 : 1);
  if (/\ba (few|couple)\b/.test(lower)) return 3;
  if (/\bdozen\b/.test(lower)) return 12;
  if (/\b(none|zero|never)\b/.test(lower)) return 0;
  return null;
}
