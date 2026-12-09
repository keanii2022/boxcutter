// Jack's desk state: demo version for the tap-through, empty version for brand-new sign-ups.
import type { Desk } from '../types';
import { DEMO_LEADS } from './leads';
import { DEMO_QUOTES } from './quotes';
import { DEMO_REVIEWS, DEMO_REVIEW_ASKS } from './reviews';
import { DEMO_POSTS } from './posts';
import { DEMO_MISSED_CALLS } from './calls';

const NO_FINDS = { clients: 0, regulars: 0, quotes: 0, unpaid: 0, reviews: 0 };

/** The demo starts before the sweep, so the first thing to try is watching Jack read the inbox. */
export const demoDesk = (): Desk => ({
  sweep: { status: 'never', sources: [], range: '1y', found: { ...NO_FINDS } },
  customers: [],
  leads: DEMO_LEADS,
  quotes: DEMO_QUOTES,
  reviews: DEMO_REVIEWS,
  reviewAsks: DEMO_REVIEW_ASKS,
  posts: DEMO_POSTS,
  missedCalls: DEMO_MISSED_CALLS,
});

export const emptyDesk = (): Desk => ({
  sweep: { status: 'never', sources: [], range: '1y', found: { ...NO_FINDS } },
  customers: [],
  leads: [],
  quotes: [],
  reviews: [],
  reviewAsks: [],
  posts: [],
  missedCalls: [],
});
