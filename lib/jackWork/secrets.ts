import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

// Sign-in tokens for owners' accounts are stored as iv.tag.ciphertext (base64url), AES-256-GCM.
// The key never touches the database: it lives only in the server's env (JACK_TOKEN_KEY, 32 bytes base64).

function keyFrom(base64: string | undefined) {
  const key = base64 ? Buffer.from(base64, 'base64') : null;
  if (!key || key.length !== 32) throw new Error('JACK_TOKEN_KEY must be 32 bytes, base64');
  return key;
}

export function sealToken(plain: string, base64Key = process.env.JACK_TOKEN_KEY) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', keyFrom(base64Key), iv);
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString('base64url')).join('.');
}

export function openToken(sealed: string, base64Key = process.env.JACK_TOKEN_KEY) {
  const [iv, tag, data] = sealed.split('.').map((part) => Buffer.from(part, 'base64url'));
  if (!iv || !tag || !data || iv.length !== 12 || tag.length !== 16) throw new Error('Not a sealed token');
  const decipher = createDecipheriv('aes-256-gcm', keyFrom(base64Key), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

// The Google sign-in round trip carries who started it in `state`, signed so nobody can attach their
// Gmail to someone else's Jack. Its key is derived from the token key, so there's no second secret to keep.
const stateKey = (base64Key: string | undefined) => createHmac('sha256', keyFrom(base64Key)).update('jack-connect-state').digest();

export const STATE_TTL_MS = 15 * 60_000;

export function signState(ownerId: string, now: number, base64Key = process.env.JACK_TOKEN_KEY) {
  const payload = Buffer.from(JSON.stringify({ o: ownerId, e: now + STATE_TTL_MS, n: randomBytes(8).toString('base64url') })).toString('base64url');
  const mac = createHmac('sha256', stateKey(base64Key)).update(payload).digest('base64url');
  return `${payload}.${mac}`;
}

/** The owner who started the sign-in, or null if the state was changed, is from another key, or is too old. */
export function verifyState(state: string, now: number, base64Key = process.env.JACK_TOKEN_KEY): string | null {
  const [payload, mac] = state.split('.');
  if (!payload || !mac) return null;
  const expected = createHmac('sha256', stateKey(base64Key)).update(payload).digest();
  const given = Buffer.from(mac, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const { o, e } = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { o?: unknown; e?: unknown };
    return typeof o === 'string' && typeof e === 'number' && e > now ? o : null;
  } catch {
    return null;
  }
}
