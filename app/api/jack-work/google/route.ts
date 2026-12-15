import { disconnectGmail, googleClient, startGmail } from '@/lib/jackWork/connect';
import { ownerFrom, withJack } from '@/lib/jackWork/server';

type Body = { action?: string; businessName?: string; language?: string; email?: string };

// The portal's Gmail card: start a Google sign-in, or take Gmail away.
export async function POST(request: Request) {
  const ownerId = await ownerFrom(request);
  if (!ownerId) return Response.json({ error: 'signin' }, { status: 401 });
  const input = ((await request.json().catch(() => null)) ?? {}) as Body;

  if (input.action === 'disconnect') {
    const done = await withJack((store) => disconnectGmail(store, ownerId).then(() => true));
    return Response.json({ ok: Boolean(done) }, { status: done ? 200 : 503 });
  }
  if (input.action !== 'start') return Response.json({ error: 'action is start or disconnect' }, { status: 400 });

  const client = googleClient(new URL(request.url).origin);
  if (!client) return Response.json({ error: 'not open yet' }, { status: 503 });
  const url = await withJack((store) => startGmail(store, client, ownerId, {
    businessName: typeof input.businessName === 'string' ? input.businessName : '',
    language: input.language === 'es' ? 'es' : 'en',
    email: typeof input.email === 'string' && input.email.includes('@') ? input.email : undefined,
  }, Date.now()));
  return url ? Response.json({ url }) : Response.json({ error: 'not open yet' }, { status: 503 });
}
