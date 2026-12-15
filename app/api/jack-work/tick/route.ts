import { runTick } from '@/lib/jackWork/tick';
import { drafter, withJack } from '@/lib/jackWork/server';

// Called by the "jack-tick" schedule in vercel.json. Every run must be safe to repeat or overlap (tick.ts).
export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) return new Response('Unauthorized', { status: 401 });
  const result = await withJack((store, channels) => runTick({ store, channels, drafter: drafter(), now: Date.now() }));
  if (result?.errors.length) console.error('[jack-tick]', result.errors);
  return Response.json(result ?? { off: true });
}
