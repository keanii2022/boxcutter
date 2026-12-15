import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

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
