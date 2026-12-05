// The facts Jack is allowed to quote. Shared by the browser (mock brain) and the server (system
// prompt + the estimate tool), so the live and mock Jack can never disagree on a number.
// Source: Keani, 2026-12-04 (replaces PLAN.md "Money (locked 2026-11-26)").

// Two hires, not two feature lists (PLAN.md Step 65): Jack works part-time, Jacques full-time.
// Same quality, different hours. Phone calls cost per minute to run, so Jacques's phone stops at
// about 15 calls a day; past that Keani quotes a custom price.
export const PLANS = [
  {
    id: 'jack', name: 'Jack', role: 'the part-timer', monthly: [200, 200], setup: 500, phone: false,
    fits: 'a few days a week; researches your market, builds lists of people to reach, drafts your emails, posts, follow-ups and cold-call scripts, answers your texts, DMs and email; everything waits for your OK; no phone line',
    setupIncludes: ['he learns your business from a short form', 'live in about a week'],
  },
  {
    id: 'jacques', name: 'Jacques', role: 'the pro', monthly: [400, 400], setup: 1000, phone: true, maxCallsPerDay: 15,
    fits: "every day; all of Jack's work, and he runs it: sends the outreach (with your OK until you trust him on his own), follows up, answers your phone in English and Spanish (up to about 15 calls a day), and a weekly note on what's working",
    setupIncludes: [
      'Keani trains him on your shop and how you talk to customers (in person around SF, or on video)',
      'his own local number, or he takes over yours',
      'connected to your calendar and booking tools',
      'you hear him on a test call before you pay setup',
      'tuned weekly for the first 30 days',
      'same-day changes, straight from Keani',
    ],
  },
];

// How paying works (Keani, 2026-12-04). Setup is paid one of two ways, customer's choice.
export const PAYING = [
  'Option 1: pay setup up front at checkout, and the first month is free.',
  'Option 2: pay the first month at checkout, and setup when Jack goes live, after you hear him on a test call. Setup at go-live can be split: Jacques is $500 at go-live and $500 the next month; Jack is $500 at go-live or two payments of $250.',
  'If a payment is missed, Jack pauses until it is caught up.',
];

// Refund rules (Keani approved 2026-12-04, written around a $300 month). "The first month" is that
// hire's monthly price, and half of it is half of that.
export const REFUNDS = [
  'Setup paid at go-live: the first month back in full within 48 hours, before setup starts. Cancel during the build: half the first month back. Don\'t like Jack on the test call: skip setup and cancel, and only the first month is kept. After go-live: cancel anytime, no refund for the month already started.',
  'Setup paid up front: everything back within 48 hours, before setup starts. Cancel during the build: setup back plus half a month\'s price. Don\'t like Jack on the test call: setup comes back minus one month\'s price, the same as paying later. Either way, a test call they don\'t like costs them one month and nothing more. After go-live: setup isn\'t refundable, and they can cancel the monthly anytime.',
  'If setup questions go unanswered for 14 days, the order pauses: pick it back up, or take half the first month back.',
];

// Paying ahead (PLAN.md billing, 2026-11-29): quarterly takes 5% off; yearly is 12 months for the
// price of 10.
export const QUARTERLY_DISCOUNT = 0.05;
export const YEARLY_MONTHS_PAID = 10;

// A part-time front-desk hire in SF, the comparison on the site and pamphlet.
export const PART_TIME_HIRE_MONTHLY = [1900, 2300];

// Growth first: finding customers is the pain every owner shares; keeping up comes second.
export const JOBS = [
  { name: 'Find customers', line: 'researches your area and builds a list of people who would want what you sell' },
  { name: 'Write it for you', line: 'emails, posts, follow-ups and cold-call scripts, in your voice, ready to send' },
  { name: 'Know your market', line: 'who your competitors are, what they charge, and where the customers are, in plain words' },
  { name: 'Follow up', line: 'checks back on open quotes, leads and no-shows so work does not go quiet' },
  { name: 'Keep up', line: 'answers texts, DMs and email; Jacques also answers the phone and books the job' },
];

// Keani speaks as "I", not "we": "we" reads like a big tech company.
export const STEPS = [
  'Talk to me. Tell me what eats your day. I listen first, then tell you straight if Jack makes sense.',
  'I build him around you: your hours, your services, the way you talk to customers. No new system to learn.',
  'He runs day and night. You stay in charge and can switch him off anytime.',
];

export const BUILT_FOR = 'small businesses of every kind (trades, salons, clinics, shops, food) and people about to start one';

// After this many visitor messages the chat steers to a call instead of going on.
export const MESSAGE_CAP = 16;
export const LONG_CHAT_LINE = "This conversation is getting extensive. Let's schedule a call so we can help you further.";
// People thinking about starting a business talk longer to build up the nerve, so they get more
// room, then a kind handoff to Keani instead of the flat line above.
export const STARTER_MESSAGE_CAP = 24;
export const STARTER_LONG_LINE = "I've really liked hearing about this, and it deserves a real conversation. Grab a time with Keani to talk it through. Your plan's already on its way to him.";
export const MAX_MESSAGE_CHARS = 600;
