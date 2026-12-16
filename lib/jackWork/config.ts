import type { ClientConfig } from '../agent/config.ts';

/** Where a new owner starts: Level 1, so every message waits for their OK. Keani tunes it on the setup call. */
export function starterConfig(ownerId: string, businessName: string, timeZone = 'America/Los_Angeles'): ClientConfig {
  return {
    clientId: ownerId,
    businessName,
    language: 'en',
    trustLevel: 1,
    coldOutreachOkInWriting: null,
    contacts: [],
    approvedLinks: [],
    approvedAttachments: [],
    approvedStatements: [],
    caps: { perHour: 20, perDay: 100 },
    quietHours: { start: '21:00', end: '08:00', timeZone },
    doNotContact: [],
    paused: false,
  };
}

/**
 * Local dev runs Jack on a file and a fake inbox, with no sign-in. Only an explicit development build counts:
 * an unset or odd NODE_ENV must never skip sign-in.
 */
export const isDevJack = (nodeEnv: string | undefined) => nodeEnv === 'development';

/** Drafting spend per owner per calendar month (UTC), in dollars. */
export const DRAFT_MONTH_CAP_USD = 5;

export function monthStart(now: number) {
  const d = new Date(now);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
}
