// Demo data for the calls tool. Invented people for the invented demo business; public repo, nothing real.
import { shortBusiness, wordsFor } from '../trades';
import type { MissedCall, PortalUser } from '../types';

const hoursAgo = (n: number) => new Date(Date.now() - n * 3_600_000).toISOString();

export const DEMO_MISSED_CALLS: MissedCall[] = [
  { id: 'mc1', from: 'Lena Brooks', number: '(415) 555-0137', at: hoursAgo(1.5), textedBack: false, note: 'No voicemail, called twice in a row' },
  { id: 'mc2', from: 'Unknown caller', number: '(415) 555-0182', at: hoursAgo(5), textedBack: false, note: 'Voicemail: asked if you groom cats' },
  { id: 'mc3', from: 'Raj Patel', number: '(415) 555-0146', at: hoursAgo(26), textedBack: true, note: 'Wanted to move Saturday to Sunday' },
];

/** The text-back Jack lines up for a missed call. It waits for the owner's Send. */
export function textBackFor(call: MissedCall, user: PortalUser | null): string {
  const from = user?.business ? ` from ${shortBusiness(user.business)}` : '';
  const hello = user?.firstName ? `Hi, this is ${user.firstName}${from}. Sorry I missed you` : 'Hi, sorry I missed you';
  const ask = /\bcats?\b/i.test(call.note ?? '') ? 'Yes, I groom cats too. Want me to find you a time?' : 'What can I help with?';
  return `${hello}, I’m ${wordsFor(user).busy} right now. ${ask}`;
}
