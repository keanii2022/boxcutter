import { checkInEmail, type CheckInLine, type RenderedEmail } from './checkInCopy.ts';
import type { JackStore, Owner } from './types.ts';

/** What the check-in needs from the owner's account and portal. */
export interface CheckInProfile {
  email: string;
  firstName: string;
  /** 24h "HH:MM" the owner picked in the portal. */
  morningAt: string;
  unsubscribed: boolean;
}

export interface CheckInMail {
  ownerId: string;
  to: string;
  language: 'en' | 'es';
  /** Same for the same owner and day, so the mail service drops a repeat even if the day marker was lost. */
  idempotencyKey: string;
  /** The sender signs the unsubscribe link, so it hands that in and gets the finished email back. */
  render(unsubscribeUrl: string): RenderedEmail;
}

export interface CheckInDeps {
  /** Null = not a real owner (no account, or the sample desk). */
  profile(ownerId: string): Promise<CheckInProfile | null>;
  send(mail: CheckInMail): Promise<void>;
}

export type CheckInOutcome = 'skipped' | 'not-yet' | 'unsubscribed' | 'done-today' | 'nothing' | 'sent';

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

/** The owner's local date ("YYYY-MM-DD") and clock ("HH:MM") at a moment. */
export function localDayAndTime(at: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(at));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '';
  return { day: `${part('year')}-${part('month')}-${part('day')}`, time: `${part('hour')}:${part('minute')}` };
}

/** Everything waiting on the owner: new leads first, then other replies, then accounts that need a fresh sign-in. */
export async function whatNeedsThem(store: JackStore, owner: Owner): Promise<CheckInLine[]> {
  const waiting = (await store.items(owner.ownerId)).filter((i) => i.status === 'waiting').reverse();
  const leads: CheckInLine[] = waiting.filter((i) => i.kind === 'lead').map((i) => ({ kind: 'lead', name: i.toName }));
  const others: CheckInLine[] = waiting.filter((i) => i.kind !== 'lead').map((i) => ({ kind: i.body ? 'reply' : 'write', name: i.toName }));
  const reconnect: CheckInLine[] = [];
  for (const account of owner.live) {
    if ((await store.connection(owner.ownerId, account))?.status === 'expired') reconnect.push({ kind: 'reconnect', account });
  }
  return [...leads, ...others, ...reconnect];
}

/** Sends the owner's morning email once per local day, after their chosen time, only when something needs them. */
export async function runCheckIn(store: JackStore, deps: CheckInDeps, owner: Owner, now: number): Promise<CheckInOutcome> {
  if (owner.config.paused) return 'skipped';
  const profile = await deps.profile(owner.ownerId);
  if (!profile || !profile.email || !CLOCK.test(profile.morningAt)) return 'skipped';
  const { day, time } = localDayAndTime(now, owner.config.quietHours.timeZone);
  if (time < profile.morningAt) return 'not-yet';
  if (profile.unsubscribed) return 'unsubscribed';

  const lines = await whatNeedsThem(store, owner);
  // The day is taken even when nothing waits, so a lead at 3pm doesn't set off a late "morning" email.
  if (!(await store.claimCheckIn(owner.ownerId, day))) return 'done-today';
  if (!lines.length) return 'nothing';

  const language = owner.config.language;
  try {
    await deps.send({
      ownerId: owner.ownerId,
      to: profile.email,
      language,
      idempotencyKey: `jack-checkin-${owner.ownerId}-${day}`,
      render: (unsubscribeUrl) => checkInEmail({ language, firstName: profile.firstName, lines, unsubscribeUrl }),
    });
  } catch (error) {
    await store.releaseCheckIn(owner.ownerId, day);
    throw error;
  }
  return 'sent';
}
