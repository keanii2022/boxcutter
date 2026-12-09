// The owner's line of work, and the small bits of sample wording that change with it.
// Bigger per-trade sets (price books, leads, post photos) live next to the tool that uses them.
// Public repo: every example here is invented.
import type { PortalUser, Trade } from './types';

export const TRADES: { id: Trade; label: string }[] = [
  { id: 'groomer', label: 'Pet grooming' },
  { id: 'cleaner', label: 'Cleaning' },
  { id: 'landscaper', label: 'Landscaping' },
  { id: 'handyman', label: 'Handyman' },
];

// Word starts, not substrings, so "Carpet Cleaning" isn't read as a pet business.
const KEYWORDS: [Trade, RegExp][] = [
  ['groomer', /groom|\bpaws?\b|\bpets?\b|\bdog/i],
  ['cleaner', /clean|\bmaids?\b|janitor/i],
  ['landscaper', /\blawn|landscap|\byards?\b|garden|\btrees?\b/i],
];

export function guessTrade(businessName: string): Trade {
  return KEYWORDS.find(([, words]) => words.test(businessName))?.[0] ?? 'handyman';
}

/** No user means the demo fallbacks are showing, and those are the groomer's. */
export function tradeOf(user: PortalUser | null | undefined): Trade {
  if (!user) return 'groomer';
  return user.trade ?? guessTrade(user.business);
}

/** "Bright Paws Mobile Grooming" reads better as "Bright Paws" in a text. */
export const shortBusiness = (business: string) =>
  business.replace(/\s+(mobile\s+)?(groom(ing|ers?)|cleaning( services?)?|landscaping)$/i, '').trim() || business;

export interface TradeWords {
  /** The everyday job, as in "due for your next ___". */
  job: string;
  /** Past-tense job line on a review ask, as in "Groomed 3 days ago". */
  doneLine: string;
  /** Why the owner couldn't pick up, finishing "I'm ___ right now". */
  busy: string;
  quoteExamples: string[];
  quoteMiss: string;
  /** Lead emails: the subject start and what a walkthrough shows. */
  pitchSubject: string;
  walkthrough: string;
  /** Posts Jack offers to write in chat. */
  chatPosts: string[];
}

export const TRADE_WORDS: Record<Trade, TradeWords> = {
  groomer: {
    job: 'groom',
    doneLine: 'Groomed',
    busy: 'with a pup',
    quoteExamples: [
      'Full groom for two doodles Saturday',
      'Bath and nails for Maria’s dog',
      'Cat groom and nails for Hana tomorrow',
      'Flea bath and teeth for Dev’s schnauzer',
    ],
    quoteMiss: 'I didn’t catch a service. Try “full groom”, “bath”, or “nails”.',
    pitchSubject: 'Grooming',
    walkthrough: 'how a grooming day would work',
    chatPosts: [
      'Fresh cut, zero car rides. This week the van is in Noe Valley Tuesday and the Mission Thursday. Reply or DM to grab a spot before they fill.',
      'Muddy paws season is here. A bath and tidy at your curb takes about an hour and your pup never leaves the block. A few openings left this week.',
      'Shout out to every nervous pup who came out of the van looking like a champ this week. New clients get 10% off their first groom through Sunday.',
    ],
  },
  cleaner: {
    job: 'clean',
    doneLine: 'Cleaned',
    busy: 'on a job',
    quoteExamples: [
      'Deep clean for Maria’s house Friday',
      'Move-out clean and oven for two units Saturday',
      'Standard clean and windows for Dev tomorrow',
    ],
    quoteMiss: 'I didn’t catch a service. Try “deep clean”, “move-out”, or “windows”.',
    pitchSubject: 'Cleaning',
    walkthrough: 'how a cleaning schedule would work',
    chatPosts: [
      'Come home to a clean house this Friday. I have two openings left in Noe Valley and the Mission. Reply or DM to grab one.',
      'Moving out this month? A move-out clean gets your deposit back and takes one less thing off your list. Booking now.',
      'Every oven has a story. This one took an hour and a lot of elbow grease. New clients get 10% off their first clean through Sunday.',
    ],
  },
  landscaper: {
    job: 'yard visit',
    doneLine: 'Yard done',
    busy: 'out on a yard',
    quoteExamples: [
      'Mow and edge for Maria Saturday',
      'Yard cleanup and hedges for Ben tomorrow',
      'Tree trim and fresh mulch for Priya Friday',
    ],
    quoteMiss: 'I didn’t catch a service. Try “mow”, “hedges”, or “cleanup”.',
    pitchSubject: 'Yard care',
    walkthrough: 'how regular yard care would work',
    chatPosts: [
      'Spring cleanup spots are filling up. I’m in Noe Valley Tuesday and Bernal Thursday. Reply or DM to get on the list.',
      'Fresh stripes, clean edges, hedges back in shape. Weekly and every-other-week mowing is open in your neighborhood.',
      'Leaves don’t rake themselves. A full yard cleanup takes me one morning. New clients get 10% off their first visit through Sunday.',
    ],
  },
  handyman: {
    job: 'visit',
    doneLine: 'Job done',
    busy: 'on a job',
    quoteExamples: [
      'Mount a TV and hang shelves for Maria Friday',
      'Leaky faucet and a door for Ben tomorrow',
      'Patch drywall and paint a room for Priya',
    ],
    quoteMiss: 'I didn’t catch a job. Try “mount a TV”, “drywall”, or “faucet”.',
    pitchSubject: 'Repairs',
    walkthrough: 'how I’d handle your fix-it list',
    chatPosts: [
      'Got a fix-it list that keeps growing? I can knock out most of it in one visit. Openings this Tuesday and Thursday.',
      'That drywall hole behind the door counts. Patch, prime and paint in an afternoon, and you’d never know it was there.',
      'TVs mounted, shelves hung, doors that finally close. New clients get 10% off their first visit through Sunday.',
    ],
  },
};

export const wordsFor = (user: PortalUser | null | undefined) => TRADE_WORDS[tradeOf(user)];
