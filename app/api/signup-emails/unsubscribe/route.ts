import { unsubscribe } from '@/lib/server/signupEmails';

// Two callers: the button on /unsubscribe (a form post, sent back to the page), and mail apps'
// one-tap unsubscribe (RFC 8058), which posts here with the ids still in the link.
export async function POST(request: Request) {
  const url = new URL(request.url);
  const form = await request.formData().catch(() => null);
  const field = (name: string) => String(form?.get(name) ?? url.searchParams.get(name) ?? '');
  const ok = await unsubscribe(field('u'), field('t'));

  if (form?.has('fromPage')) {
    const back = new URL('/unsubscribe', url.origin);
    back.searchParams.set(ok ? 'done' : 'broken', '1');
    if (field('lang') === 'es') back.searchParams.set('lang', 'es');
    return Response.redirect(back, 303);
  }
  return new Response(null, { status: ok ? 200 : 400 });
}
