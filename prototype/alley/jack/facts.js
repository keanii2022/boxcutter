// The facts Jack is allowed to quote. Shared by the browser (mock brain) and the server (system
// prompt + the estimate tool), so the live and mock Jack can never disagree on a number.
// Source: PLAN.md "Money (locked 2026-11-26)".

export const SETUP_FROM = 2500;

// Minutes are monthly call minutes; a plan's cap keeps a busy shop from running at a loss.
export const PLANS = [
  { id: 'text', name: 'No phone calls', monthly: [200, 200], minutes: 0, phone: false, fits: 'shops that mostly text or email, no phone line' },
  { id: 'starter', name: 'Starter', monthly: [300, 300], minutes: 500, phone: true, fits: 'about 5 calls a day' },
  { id: 'busy', name: 'Busy', monthly: [500, 500], minutes: 1500, phone: true, fits: 'about 15 calls a day' },
  { id: 'packed', name: 'Packed', monthly: [900, 1200], minutes: 4500, phone: true, fits: '50+ calls a day, quoted per shop' },
];

// Paying ahead (PLAN.md billing, 2026-11-29): quarterly takes 5% off; yearly is 12 months for the
// price of 10.
export const QUARTERLY_DISCOUNT = 0.05;
export const YEARLY_MONTHS_PAID = 10;

// A part-time front-desk hire in SF, the comparison on the site and pamphlet.
export const PART_TIME_HIRE_MONTHLY = [1900, 2300];

export const JOBS = [
  { name: 'Missed calls', line: 'picks up every call, even at 9pm, and gets you the details' },
  { name: 'Scheduling', line: 'books the appointment and sends the reminder, no phone tag' },
  { name: 'Quotes', line: 'asks the right questions up front so you can price the job fast' },
  { name: 'Follow-ups', line: 'checks back on open quotes and no-shows so nothing slips' },
  { name: 'Paperwork', line: 'fills in intake forms and handles the basic admin' },
];

export const STEPS = [
  'Talk to us. Tell us what eats your day. We listen first, then tell you straight if Jack makes sense.',
  'We build him around you: your hours, your services, the way you talk to customers. No new system to learn.',
  'He runs day and night. You stay in charge and can switch him off anytime.',
];

export const BUILT_FOR = 'plumbers, dental offices, property managers, contractors, salons, and any small shop with too much on the phone';

// After this many visitor messages the chat steers to a call instead of going on.
export const MESSAGE_CAP = 16;
export const LONG_CHAT_LINE = "This conversation is getting extensive. Let's schedule a call so we can help you further.";
export const MAX_MESSAGE_CHARS = 600;
