// Jack's desk state: demo version for the tap-through, empty version for brand-new sign-ups.
import type { Desk } from '../types';
import { demoLeads } from './leads';
import { demoQuotes } from './quotes';
import { demoReviews, demoReviewAsks } from './reviews';
import { demoPosts } from './posts';
import { demoMissedCalls } from './calls';

const NO_FINDS = { clients: 0, regulars: 0, quotes: 0, unpaid: 0, reviews: 0 };

/** The demo starts before the sweep, so the first thing to try is watching Jack read the inbox. */
export const demoDesk = (): Desk => ({
  sweep: { status: 'never', sources: [], range: '1y', found: { ...NO_FINDS } },
  customers: [],
  leads: demoLeads(),
  quotes: demoQuotes(),
  reviews: demoReviews(),
  reviewAsks: demoReviewAsks(),
  posts: demoPosts(),
  missedCalls: demoMissedCalls(),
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
