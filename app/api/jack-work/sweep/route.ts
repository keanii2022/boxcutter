import { gmailDeps, googleClient } from '@/lib/jackWork/connect';
import { SignedOut, gmailHeaders } from '@/lib/jackWork/gmail';
import { readJsonBody, tooLarge } from '@/lib/jackWork/requestBody';
import { ownerFrom, withJack } from '@/lib/jackWork/server';
import { SWEEP_MAX_MESSAGES, groupPeople, sweepSince, type SweepResult } from '@/lib/jackWork/sweep';

// A few hundred header reads, ten at a time.
export const maxDuration = 60;

/** The owner tapped start: read recent Gmail headers and hand back who Jack found. Nothing is saved here. */
export async function POST(request: Request) {
  const ownerId = await ownerFrom(request);
  if (!ownerId) return Response.json({ ok: false, reason: 'error' } satisfies SweepResult, { status: 401 });
  // The sweep takes no input; this only refuses a big upload.
  if (!(await readJsonBody(request, 1_000))) return tooLarge();
  const google = googleClient('');
  if (!google) return Response.json({ ok: false, reason: 'off' } satisfies SweepResult);
  const now = Date.now();

  const result = await withJack(async (store): Promise<SweepResult> => {
    const connection = await store.connection(ownerId, 'gmail');
    if (connection?.status === 'expired') return { ok: false, reason: 'expired' };
    if (connection?.status !== 'connected') return { ok: false, reason: 'not-connected' };
    const owner = await store.owner(ownerId);
    const since = sweepSince(now);
    try {
      const { email, mail, capped } = await gmailHeaders(gmailDeps(store, google)).recent(ownerId, { after: since, max: SWEEP_MAX_MESSAGES });
      const people = groupPeople(mail, { ownerEmail: email, timeZone: owner?.config.quietHours.timeZone ?? 'America/Los_Angeles' });
      return { ok: true, people, read: mail.length, since, capped };
    } catch (error) {
      if (error instanceof SignedOut) return { ok: false, reason: 'expired' };
      console.error('sweep failed', error instanceof Error ? error.message : error);
      return { ok: false, reason: 'error' };
    }
  });
  return Response.json(result ?? ({ ok: false, reason: 'error' } satisfies SweepResult), { headers: { 'Cache-Control': 'no-store' } });
}
