import { starterConfig } from '@/lib/jackWork/config';
import { dropInTestInbox } from '@/lib/jackWork/testInbox';
import { runTick } from '@/lib/jackWork/tick';
import { DEV_OWNER, devJack, drafter, withJack } from '@/lib/jackWork/server';
import { withDevData } from '@/lib/jackWork/devStore';
import { readJsonBody, tooLarge } from '@/lib/jackWork/requestBody';

// Local dev only: drop a fake email in the test inbox, or run Jack's check with the clock pushed ahead.
// Nothing here can reach a real person; the test inbox only writes to the dev file.

type Body = { action?: string; from?: string; fromName?: string; subject?: string; body?: string; plusMinutes?: number };

export async function POST(request: Request) {
  if (!devJack) return new Response('Not found', { status: 404 });
  const body = await readJsonBody(request, 32_000);
  if (!body) return tooLarge();
  const input = (body.json ?? {}) as Body;
  const now = Date.now() + Math.max(0, Number(input.plusMinutes) || 0) * 60_000;

  if (input.action === 'email') {
    await withDevData(async (store, _inbox, data) => {
      if (!(await store.owner(DEV_OWNER))) {
        await store.saveOwner({ ownerId: DEV_OWNER, config: starterConfig(DEV_OWNER, 'Harborline Bikes'), live: ['test-inbox'] });
      }
      dropInTestInbox(data, DEV_OWNER, {
        id: `dev-${now}-${Math.random().toString(36).slice(2, 7)}`,
        from: input.from || 'ana.rider@example.com',
        fromName: input.fromName || 'Ana Rider',
        subject: input.subject || 'Flat tire',
        body: input.body || 'Hi! My back tire went flat on the way to work. Can you fix it this week, and about how much is it?',
        at: now,
      });
    });
  } else if (input.action !== 'tick') {
    return Response.json({ error: 'action is email or tick' }, { status: 400 });
  }

  // An email gets checked right away here; in production the 15-minute schedule does it.
  const result = await withJack((store, channels) => runTick({ store, channels, drafter: drafter(), now }));
  const sent = await withDevData(async (_s, _i, data) => data.testMail[DEV_OWNER]?.sent ?? []);
  return Response.json({ tick: result, sentSoFar: sent.length, lastSent: sent.at(-1) ?? null });
}
