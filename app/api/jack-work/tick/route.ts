import type { CheckInDeps } from '@/lib/jackWork/checkIn';
import { runTick } from '@/lib/jackWork/tick';
import { devJack, drafter, withJack } from '@/lib/jackWork/server';
import { store as serviceStore } from '@/lib/server/guard/store';
import { canEmailOwners, hasUnsubscribed, sendOwnerEmail } from '@/lib/server/signupEmails';

// Called by the "jack-tick" schedule in vercel.json. Every run must be safe to repeat or overlap (tick.ts).
export const maxDuration = 60;

// Real owners only: local dev has no accounts to mail, and nothing goes out without the mail keys.
function checkInDeps(): CheckInDeps | undefined {
  const db = serviceStore();
  if (devJack || !db || !canEmailOwners()) return undefined;
  return {
    async profile(ownerId) {
      const [account, portal] = await Promise.all([
        db.auth.admin.getUserById(ownerId),
        // Just the fields it needs: the whole portal state can be close to a megabyte.
        db.from('portal_state').select('morningAt:state->onboarding->>morningAt, firstName:state->user->>firstName, demo:state->>demo').eq('user_id', ownerId).maybeSingle(),
      ]);
      if (portal.error) throw new Error(portal.error.message);
      const user = account.data.user;
      const row = portal.data as { morningAt: string | null; firstName: string | null; demo: string | null } | null;
      if (!user?.email || !row?.morningAt || row.demo) return null;
      return { email: user.email, firstName: row.firstName ?? '', morningAt: row.morningAt, unsubscribed: hasUnsubscribed(user) };
    },
    send: ({ ownerId, to, language, idempotencyKey, render }) => sendOwnerEmail({ userId: ownerId, to, lang: language, idempotencyKey, render }),
  };
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) return new Response('Unauthorized', { status: 401 });
  const result = await withJack((store, channels) => runTick({ store, channels, drafter: drafter(), now: Date.now(), checkIn: checkInDeps() }));
  if (result?.errors.length) console.error('[jack-tick]', result.errors);
  return Response.json(result ?? { off: true });
}
