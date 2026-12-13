import { store } from '@/lib/server/guard/store';
import { startSignupEmails } from '@/lib/server/signupEmails';

// The portal calls this right after any sign-in; only a brand-new account actually gets the welcome.
export async function POST(request: Request) {
  const jwt = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  const db = store();
  if (!jwt || !db) return Response.json({ status: 'off' });
  const { data, error } = await db.auth.getUser(jwt);
  if (error || !data.user) return Response.json({ status: 'signin' }, { status: 401 });

  const body = (await request.json().catch(() => ({}))) as { lang?: string };
  const status = await startSignupEmails(data.user, body.lang === 'es' ? 'es' : 'en');
  return Response.json({ status });
}
