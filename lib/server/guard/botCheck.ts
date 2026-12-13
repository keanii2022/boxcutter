import 'server-only';

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

export const botCheckReady = () => Boolean(process.env.TURNSTILE_SECRET_KEY);

/** Cloudflare Turnstile server check. Any doubt (no token, timeout, bad answer) counts as a bot. */
export async function passesBotCheck(token: string | null, ip: string) {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret || !token) return false;
  try {
    const body = new URLSearchParams({ secret, response: token });
    if (ip !== 'unknown') body.set('remoteip', ip);
    const response = await fetch(VERIFY_URL, { method: 'POST', body, signal: AbortSignal.timeout(5000), cache: 'no-store' });
    if (!response.ok) return false;
    const result = (await response.json()) as { success?: boolean };
    return result.success === true;
  } catch (error) {
    console.error('[guard] bot check failed', error);
    return false;
  }
}
