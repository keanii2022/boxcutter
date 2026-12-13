// The facts Jack is allowed to quote. Shared by the browser (mock brain) and the server (system
// prompt + the estimate tool), so the live and mock Jack can never disagree on a number.
// Source: Keani, 2026-12-04 (replaces PLAN.md "Money (locked 2026-11-26)"); prices raised and founding
// spots added after the crew review the same day (Jack $250, Jacques $450).

// Two hires, not two feature lists (PLAN.md Step 65): Jack works part-time, Jacques full-time.
// Same quality, different hours. Phone calls cost per minute to run, so Jacques's phone stops at
// about 15 calls a day; past that Keani quotes a custom price.
export const PLANS = [
  {
    id: 'jack', name: 'Jack', role: 'the part-timer', monthly: [250, 250], setup: 500, phone: false,
    fits: 'a few days a week; researches your market, builds lists of people to reach, drafts your emails, posts, follow-ups and cold-call scripts, answers your texts, DMs and email, asks happy customers for reviews and keeps your Google listing up to date; everything waits for your OK; no phone line',
    setupIncludes: ['he learns your business from a short form', 'live in 5–7 business days'],
  },
  {
    id: 'jacques', name: 'Jacques', role: 'the pro', monthly: [450, 450], setup: 1000, phone: true, maxCallsPerDay: 15,
    fits: "every day; all of Jack's work, and he runs it: sends the outreach (with your OK until you trust him on his own), follows up, answers your phone in English and Spanish (up to about 15 calls a day), and a weekly note on what's working",
    setupIncludes: [
      'Keani trains him on your shop and how you talk to customers over video',
      'his own local number, or he takes over yours',
      'connected to your calendar and booking tools',
      'you hear him on a test call before you pay setup',
      'live in 10–15 business days, sometimes longer while the phone carriers approve texting',
      'tuned weekly for the first 30 days',
      'changes within one business day, straight from Keani',
    ],
  },
];

// Founding clients (2026-12-04): Jacques is new, so the first few get a better deal in exchange for
// patience and feedback while he's polished. Keani changes `spotsLeft` by hand as they fill.
export const FOUNDING = {
  plan: 'jacques', spots: 3, spotsLeft: 3, setup: 500, monthly: 400,
  line: 'Founding clients: the first 3 Jacques clients get setup for $500 instead of $1,000 and keep $400 a month for good, in exchange for feedback while he is new.',
};

// Someone starting a business: Keani sets up a site, booking and payments, quoted on the call.
export const STARTER_FROM = 750;

// How paying works (Keani, 2026-12-04). Setup is paid one of two ways, customer's choice.
export const PAYING = [
  'Option 1: pay setup up front at checkout, and the first month is free.',
  'Option 2: pay the first month at checkout, and setup when he goes live, after the tryout (a test call for Jacques, a week of sample drafts for Jack). Setup at go-live can be split: Jacques is $500 at go-live and $500 the next month; Jack is $500 at go-live or two payments of $250.',
  'If a payment is missed, Jack pauses until it is caught up.',
];

// Refund rules (Keani approved 2026-12-04, written around a $300 month). "The first month" is that
// hire's monthly price, and half of it is half of that.
export const REFUNDS = [
  'Setup paid at go-live: the first month back in full within 48 hours, before setup starts. Cancel during the build: half the first month back. Don\'t like him in the tryout: skip setup and cancel, and only the first month is kept. After go-live: cancel anytime, no refund for the month already started.',
  'Setup paid up front: everything back within 48 hours, before setup starts. Cancel during the build: setup back plus half a month\'s price. Don\'t like him in the tryout: setup comes back minus one month\'s price, the same as paying later. Either way, a tryout they don\'t like costs them one month and nothing more. After go-live: setup isn\'t refundable, and they can cancel the monthly anytime.',
  'If setup questions go unanswered for 14 days, the order pauses: pick it back up, or take half the first month back.',
];

// Control and safety promises (Keani, 2026-12-08). The portal agreement shows these and Jack may
// quote them; each one has to stay true in how Keani runs things.
export const TRUST = [
  'Jack starts at Level 1: every email, text, post and reply waits for their OK before it goes out.',
  'Cold outreach to people who haven\'t contacted them always needs their OK, whatever his level.',
  'Giving Jack more freedom is a signed request. Keani reviews and tests it before it goes live. Taking a freedom away is instant.',
  'One tap pauses Jack. While paused, nothing goes out.',
  'They connect each account on that company\'s own sign-in page and choose exactly what Jack may do there, account by account. Keani never sees or stores their passwords.',
  'They can disconnect any account anytime, from the portal or from that company\'s own settings.',
];

// Paying ahead (PLAN.md billing, 2026-11-29; quarterly raised 2026-12-10 so it doesn't look broken
// beside yearly): quarterly takes 10% off; yearly is 12 months for the price of 10 (about 17% off).
export const QUARTERLY_DISCOUNT = 0.1;
export const YEARLY_MONTHS_PAID = 10;

// A part-time front-desk hire in SF, the comparison on the site and pamphlet.
export const PART_TIME_HIRE_MONTHLY = [1900, 2300];

// Growth first: finding customers is the pain every owner shares; keeping up comes second.
export const JOBS = [
  { name: 'Find customers', line: 'researches your area and builds a list of people who would want what you sell' },
  { name: 'Write it for you', line: 'emails, posts, follow-ups and cold-call scripts, in your voice, ready to send' },
  { name: 'Know your market', line: 'who your competitors are, what they charge, and where the customers are, in plain words' },
  { name: 'Follow up', line: 'checks back on open quotes, leads and no-shows so work does not go quiet' },
  { name: 'Get reviews', line: 'asks happy customers for a review and keeps your Google listing up to date' },
  { name: 'Keep up', line: 'answers texts, DMs and email; Jacques also answers the phone and books the job' },
];

// Keani speaks as "I", not "we": "we" reads like a big tech company.
export const STEPS = [
  'Talk to me. Tell me what eats your day. I listen first, then tell you straight if Jack makes sense.',
  'I build him around you: your hours, your services, the way you talk to customers. No new system to learn.',
  'He keeps working while you are busy. You stay in charge and can switch him off anytime.',
];

export const BUILT_FOR = 'small businesses of every kind (trades, salons, clinics, shops, food) and people about to start one';

// After this many visitor messages the chat steers to a call instead of going on.
export const MESSAGE_CAP = 16;
export const LONG_CHAT_LINE = "This is getting long, in a good way. Grab a time with Keani and he'll take it from here.";
// People thinking about starting a business talk longer to build up the nerve, so they get more
// room, then a kind handoff to Keani instead of the flat line above.
export const STARTER_MESSAGE_CAP = 24;
export const STARTER_LONG_LINE = "I've really liked hearing about this, and it deserves a real conversation. Grab a time with Keani to talk it through. Your plan's saved for him.";
export const MAX_MESSAGE_CHARS = 600;
