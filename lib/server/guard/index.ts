import 'server-only';
import { botCheckReady, passesBotCheck } from './botCheck';
import type { ModelUsage, PaidFeature } from './limits';
import { claim, record, release, store } from './store';

export type { ModelUsage, PaidFeature } from './limits';

/**
 * Why a paid call was refused. Every reason means the same thing to the visitor: the free version
 * keeps working. off = keys missing or the store is down, signin = no account, unverified = email
 * not confirmed, bot = failed the bot check, busy = too much from this network, used = feature cap
 * reached, spent = this person's dollar cap reached.
 */
export type GuardReason = 'off' | 'signin' | 'unverified' | 'bot' | 'busy' | 'used' | 'spent';

export type GuardResult = { ok: true; userId: string; ip: string; ticket: number } | { ok: false; reason: GuardReason };

/** The browser sends the bot-check token in this header, beside its Supabase access token. */
export const BOT_CHECK_HEADER = 'x-bot-check';

export function clientIp(request: Request) {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}

/** Paid calls run only when every key they need is set; otherwise the tools stay on their free version. */
export const paidCallsReady = () => Boolean(process.env.ANTHROPIC_API_KEY && store() && botCheckReady());

/**
 * Gate for one paid model call by a signed-in visitor (idea starter, paste-their-text).
 * On ok the call is already counted: follow it with recordSpend, or releasePaidCall if the model
 * call failed before it cost anything. Never throws.
 */
export async function checkPaidCall(request: Request, feature: Exclude<PaidFeature, 'jack'>): Promise<GuardResult> {
  const db = store();
  if (!process.env.ANTHROPIC_API_KEY || !db || !botCheckReady()) return { ok: false, reason: 'off' };

  const token = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return { ok: false, reason: 'signin' };
  const ip = clientIp(request);

  try {
    const { data, error } = await db.auth.getUser(token);
    if (error || !data.user) return { ok: false, reason: 'signin' };
    if (!data.user.email_confirmed_at) return { ok: false, reason: 'unverified' };

    if (!(await passesBotCheck(request.headers.get(BOT_CHECK_HEADER), ip))) return { ok: false, reason: 'bot' };

    const booked = await claim(db, feature, data.user.id, ip);
    if (booked.ticket === null) return { ok: false, reason: booked.reason };
    return { ok: true, userId: data.user.id, ip, ticket: booked.ticket };
  } catch (error) {
    console.error(`[guard] ${feature} check failed`, error);
    return { ok: false, reason: 'off' };
  }
}

/** Logs what a paid call cost. Pass the model's usage (summed if it took several rounds). Never throws. */
export async function recordSpend(ticket: number, usage: ModelUsage) {
  const db = store();
  if (!db) return;
  try {
    await record(db, ticket, usage);
  } catch (error) {
    console.error(`[guard] could not log spend for ticket ${ticket}`, error);
  }
}

/** Gives the call back when the model never answered, so a failure doesn't use up someone's cap. Never throws. */
export async function releasePaidCall(ticket: number) {
  const db = store();
  if (!db) return;
  try {
    await release(db, ticket);
  } catch (error) {
    console.error(`[guard] could not release ticket ${ticket}`, error);
  }
}

/**
 * Jack's meter: he stays open without an account, so he is capped per IP. Returns null when the
 * store isn't set up, and Jack keeps only his in-memory caps.
 */
export function jackMeter() {
  const db = store();
  if (!db) return null;
  return {
    /** A ticket, null when this IP is over a cap, or undefined when the store is down (Jack carries on). */
    async claim(ip: string): Promise<number | null | undefined> {
      try {
        return (await claim(db, 'jack', null, ip)).ticket;
      } catch (error) {
        console.error('[guard] jack claim failed', error);
        return undefined;
      }
    },
    record: recordSpend,
    release: releasePaidCall,
  };
}
