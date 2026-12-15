import { finishGmail, googleClient } from '@/lib/jackWork/connect';
import { withJack } from '@/lib/jackWork/server';

// Google sends the owner back here. Who they are comes from the signed state, not a session: on an iPhone
// this can open in Safari instead of the home-screen app, where the portal isn't signed in.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const client = googleClient(url.origin);
  const result = client
    ? await withJack((store) => finishGmail(store, client, {
      code: url.searchParams.get('code'),
      state: url.searchParams.get('state'),
      error: url.searchParams.get('error'),
    }, Date.now())).catch((error: Error) => {
      console.error('[gmail-connect]', error.message);
      return 'error' as const;
    })
    : null;
  return Response.redirect(new URL(`/portal/connected?gmail=${result ?? 'error'}`, url.origin), 303);
}
