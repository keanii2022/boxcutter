import { CALENDAR_SCOPES, hasCalendarScopes } from './calendar.ts';
import { starterConfig } from './config.ts';
import { GMAIL_SCOPES, GOOGLE_REVOKE_URL, GOOGLE_TOKEN_URL, googleAuthUrl, hasGmailScopes, type GmailAccount, type GmailDeps } from './gmail.ts';
import { openToken, sealToken, signState, verifyState } from './secrets.ts';
import type { JackStore } from './types.ts';

/** Google's OAuth client for Jack's Gmail. Its own Google Cloud project, apart from the portal's Google sign-in. */
export interface GoogleClient {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export const CALLBACK_PATH = '/api/jack-work/google/callback';

/** Null until Keani sets GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET (and the token key the sign-in is sealed with). */
export function googleClient(origin: string, env: Record<string, string | undefined> = process.env): GoogleClient | null {
  const clientId = env.GOOGLE_CLIENT_ID;
  const clientSecret = env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret || !env.JACK_TOKEN_KEY) return null;
  return { clientId, clientSecret, redirectUri: `${origin}${CALLBACK_PATH}` };
}

/**
 * Where the owner's Google sign-in stands, for the portal's card. off = Gmail connecting isn't open yet.
 * no-calendar = Gmail works but the calendar wasn't given (unticked, or connected before it was asked for).
 */
export type GmailStatus = 'off' | 'todo' | 'connected' | 'no-calendar' | 'expired';

export async function gmailStatus(store: JackStore, ownerId: string, open: boolean): Promise<GmailStatus> {
  if (!open) return 'off';
  const connection = await store.connection(ownerId, 'gmail');
  if (connection?.status === 'connected' && !hasCalendarScopes(connection.scopes)) return 'no-calendar';
  return connection?.status ?? 'todo';
}

/** Step one: the Google page to send the owner to. Makes their Jack record now, so the return only adds Gmail. */
export async function startGmail(store: JackStore, client: GoogleClient, ownerId: string, profile: { businessName: string; language: 'en' | 'es'; email?: string }, now: number) {
  if (!(await store.owner(ownerId))) {
    const config = { ...starterConfig(ownerId, profile.businessName.trim().slice(0, 80) || 'Your business'), language: profile.language };
    await store.saveOwner({ ownerId, config, live: [] });
  }
  return googleAuthUrl({ clientId: client.clientId, redirectUri: client.redirectUri, state: signState(ownerId, now), loginHint: profile.email });
}

export type ConnectResult = 'connected' | 'denied' | 'missing' | 'expired' | 'error';

/** Step two, on Google's return: trade the code for a sign-in, seal it, and turn Gmail on for that owner. */
export async function finishGmail(store: JackStore, client: GoogleClient, query: { code?: string | null; state?: string | null; error?: string | null }, now: number, http: typeof fetch = fetch): Promise<ConnectResult> {
  const ownerId = query.state ? verifyState(query.state, now) : null;
  if (!ownerId) return 'expired';
  if (query.error || !query.code) return 'denied';

  const res = await http(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code: query.code, client_id: client.clientId, client_secret: client.clientSecret, redirect_uri: client.redirectUri, grant_type: 'authorization_code' }),
  });
  const token = (await res.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; scope?: string };
  if (!res.ok || !token.access_token) return 'error';
  const granted = (token.scope ?? '').split(' ');
  if (!hasGmailScopes(token.scope ?? '')) {
    await revoke(token.access_token, http);
    return 'missing';
  }
  if (!token.refresh_token) return 'error';

  const profile = await http('https://gmail.googleapis.com/gmail/v1/users/me/profile', { headers: { Authorization: `Bearer ${token.access_token}` } });
  const { emailAddress } = (await profile.json().catch(() => ({}))) as { emailAddress?: string };
  if (!profile.ok || !emailAddress) return 'error';

  const account: GmailAccount = { refreshToken: token.refresh_token, email: emailAddress.toLowerCase(), since: now };
  await store.saveConnection({ ownerId, account: 'gmail', status: 'connected', tokenCipher: sealToken(JSON.stringify(account)), scopes: [...GMAIL_SCOPES, ...CALENDAR_SCOPES.filter((s) => granted.includes(s))] });
  const owner = await store.owner(ownerId);
  if (owner && !owner.live.includes('gmail')) await store.saveOwner({ ...owner, live: [...owner.live, 'gmail'] });
  return 'connected';
}

/** The owner takes Gmail away: Google forgets the sign-in, the server forgets the token, Jack stops reading. */
export async function disconnectGmail(store: JackStore, ownerId: string, http: typeof fetch = fetch) {
  const connection = await store.connection(ownerId, 'gmail');
  const account = connection?.tokenCipher ? readAccount(connection.tokenCipher) : null;
  if (account) await revoke(account.refreshToken, http);
  await store.removeConnection(ownerId, 'gmail');
  await dropGmail(store, ownerId);
}

/** What the Gmail channel needs from the store: the opened sign-in, and a way to mark it dead. */
export function gmailDeps(store: JackStore, client: GoogleClient, http?: typeof fetch): GmailDeps {
  return {
    clientId: client.clientId,
    clientSecret: client.clientSecret,
    fetch: http,
    async account(ownerId) {
      const connection = await store.connection(ownerId, 'gmail');
      return connection?.status === 'connected' && connection.tokenCipher ? readAccount(connection.tokenCipher) : null;
    },
    async calendar(ownerId) {
      const connection = await store.connection(ownerId, 'gmail');
      return connection?.status === 'connected' && hasCalendarScopes(connection.scopes);
    },
    async signedOut(ownerId) {
      const connection = await store.connection(ownerId, 'gmail');
      if (connection) await store.saveConnection({ ...connection, status: 'expired' });
      await dropGmail(store, ownerId);
    },
  };
}

function readAccount(sealed: string): GmailAccount | null {
  try {
    return JSON.parse(openToken(sealed)) as GmailAccount;
  } catch {
    return null;
  }
}

async function dropGmail(store: JackStore, ownerId: string) {
  const owner = await store.owner(ownerId);
  if (owner?.live.includes('gmail')) await store.saveOwner({ ...owner, live: owner.live.filter((c) => c !== 'gmail') });
}

// Best effort: a token Google already dropped answers 400, which is the same outcome.
async function revoke(token: string, http: typeof fetch) {
  await http(GOOGLE_REVOKE_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token }) }).catch(() => {});
}
