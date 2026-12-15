import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { User } from '@supabase/supabase-js';
import { store } from './guard/store';
import { SITE, signupEmail, type EmailLang, type SignupEmailKind } from './signupEmailCopy';

const RESEND = 'https://api.resend.com/emails';
const DAY = 86_400_000;
// Resend holds the later two and sends them itself (it takes up to 30 days ahead), so no scheduler runs here.
const SEQUENCE: { kind: SignupEmailKind; after: number }[] = [
  { kind: 'welcome', after: 0 },
  { kind: 'tip', after: 3 * DAY },
  { kind: 'checkin', after: 10 * DAY },
];
// Only brand-new accounts start the emails, so people who signed up before this existed, or who
// sign in again later, never get a surprise welcome.
const NEW_ACCOUNT_MS = DAY;

type SequenceState = { startedAt: string; ids: string[]; unsubscribedAt?: string };
const stateOf = (user: User) => user.app_metadata?.signup_emails as SequenceState | undefined;

function mailConfig() {
  const apiKey = process.env.RESEND_API_KEY;
  // The service key never leaves the server, so it can sign unsubscribe links without another secret to manage.
  const signingKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const db = store();
  if (!apiKey || !signingKey || !db) return null;
  return {
    apiKey,
    signingKey,
    db,
    from: process.env.SIGNUP_EMAIL_FROM || 'BoxCutter <hello@boxcuttersf.com>',
    checkinFrom: process.env.SIGNUP_CHECKIN_FROM || 'Keani at BoxCutter <hello@boxcuttersf.com>',
    replyTo: process.env.LEAD_EMAIL_TO || undefined,
  };
}

const unsubscribeToken = (signingKey: string, userId: string) =>
  createHmac('sha256', signingKey).update(`unsubscribe:${userId}`).digest().subarray(0, 16);

const unsubscribeUrl = (token: string, userId: string, lang: EmailLang, path = '/unsubscribe') =>
  `${SITE}${path}?u=${userId}&t=${token}${lang === 'es' ? '&lang=es' : ''}`;

/** True when owner emails can go out: the mail service and the link-signing key are both set. */
export const canEmailOwners = () => mailConfig() !== null;

/** They used an unsubscribe link from any BoxCutter email. */
export const hasUnsubscribed = (user: User) => Boolean(stateOf(user)?.unsubscribedAt);

type OwnerEmail = { subject: string; html: string; text: string };

/** One email to an owner from the welcome emails' sender: same from address, reply-to and signed unsubscribe link. Throws if it didn't go. */
export async function sendOwnerEmail(input: {
  userId: string;
  to: string;
  lang: EmailLang;
  idempotencyKey: string;
  render: (unsubscribeUrl: string) => OwnerEmail;
}): Promise<void> {
  const config = mailConfig();
  if (!config) throw new Error('mail is not set up');
  const token = unsubscribeToken(config.signingKey, input.userId).toString('hex');
  const mail = input.render(unsubscribeUrl(token, input.userId, input.lang));
  const response = await fetch(RESEND, {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': input.idempotencyKey },
    body: JSON.stringify({
      from: config.from,
      to: [input.to],
      reply_to: config.replyTo,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
      headers: {
        'List-Unsubscribe': `<${unsubscribeUrl(token, input.userId, input.lang, '/api/signup-emails/unsubscribe')}>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
    }),
  });
  if (!response.ok) throw new Error(`mail ${response.status} ${(await response.text()).slice(0, 200)}`);
}

export type StartResult = 'off' | 'not-new' | 'already' | 'sent' | 'failed';

export async function startSignupEmails(user: User, lang: EmailLang): Promise<StartResult> {
  const config = mailConfig();
  if (!config) return 'off';
  if (stateOf(user)) return 'already';
  if (!user.email || Date.now() - new Date(user.created_at).getTime() > NEW_ACCOUNT_MS) return 'not-new';

  const meta = user.user_metadata ?? {};
  const firstName = String(meta.given_name ?? meta.full_name ?? meta.name ?? '').trim().split(/\s+/)[0] ?? '';
  const token = unsubscribeToken(config.signingKey, user.id).toString('hex');
  // Timed from the account, not from this request, so a repeat request sends Resend the identical body
  // and its Idempotency-Key returns the first answer instead of a conflict.
  const start = new Date(user.created_at).getTime();
  const ids: string[] = [];

  for (const { kind, after } of SEQUENCE) {
    const mail = signupEmail(kind, lang, firstName, unsubscribeUrl(token, user.id, lang));
    const response = await fetch(RESEND, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
        // Two tabs finishing sign-in at once still send each email once: Resend answers a repeat with the first result.
        'Idempotency-Key': `signup-${kind}-${user.id}`,
      },
      body: JSON.stringify({
        from: kind === 'checkin' ? config.checkinFrom : config.from,
        to: [user.email],
        reply_to: config.replyTo,
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
        ...(after ? { scheduled_at: new Date(start + after).toISOString() } : {}),
        headers: {
          'List-Unsubscribe': `<${unsubscribeUrl(token, user.id, lang, '/api/signup-emails/unsubscribe')}>`,
          'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        },
      }),
    }).catch((error: Error) => error);
    if (response instanceof Error || !response.ok) {
      const why = response instanceof Error ? response.message : `${response.status} ${(await response.text()).slice(0, 200)}`;
      console.error(`[signup-emails] ${kind} for ${user.id} failed: ${why}`);
      break;
    }
    ids.push(((await response.json()) as { id: string }).id);
  }
  if (!ids.length) return 'failed';

  // A request that raced this one may have saved a fuller list already; never shrink it.
  const latest = await config.db.auth.admin.getUserById(user.id);
  const saved = latest.data.user ? stateOf(latest.data.user) : undefined;
  if (saved && saved.ids.length >= ids.length) return 'already';
  const state: SequenceState = { startedAt: new Date(start).toISOString(), ids };
  // Supabase merges app_metadata by top-level key, so only this key is sent.
  const { error } = await config.db.auth.admin.updateUserById(user.id, { app_metadata: { signup_emails: state } });
  if (error) console.error(`[signup-emails] couldn't save state for ${user.id}: ${error.message}`);
  return ids.length === SEQUENCE.length ? 'sent' : 'failed';
}

/** Cancels whatever hasn't gone out yet. True when the link was real, even if they'd already left. */
export async function unsubscribe(userId: string, token: string): Promise<boolean> {
  const config = mailConfig();
  if (!config || !/^[0-9a-f-]{36}$/i.test(userId) || !/^[0-9a-f]{32}$/i.test(token)) return false;
  if (!timingSafeEqual(unsubscribeToken(config.signingKey, userId), Buffer.from(token, 'hex'))) return false;

  const { data, error } = await config.db.auth.admin.getUserById(userId);
  if (error || !data.user) return false;
  const state = stateOf(data.user);
  if (state?.unsubscribedAt) return true;
  if (!state) {
    // No welcome series to cancel, but Jack's morning email reads this mark too.
    const now = new Date().toISOString();
    const marked = await config.db.auth.admin.updateUserById(userId, { app_metadata: { signup_emails: { startedAt: now, ids: [], unsubscribedAt: now } } });
    if (marked.error) console.error(`[signup-emails] couldn't mark ${userId} unsubscribed: ${marked.error.message}`);
    return true;
  }

  const startedAt = new Date(state.startedAt).getTime();
  await Promise.allSettled(
    state.ids.slice(1).map(async (id, i) => {
      if (startedAt + SEQUENCE[i + 1].after < Date.now()) return; // already went out
      try {
        const response = await fetch(`${RESEND}/${id}/cancel`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${config.apiKey}` },
        });
        if (!response.ok) console.error(`[signup-emails] cancel ${id} for ${userId} failed: ${response.status} ${(await response.text()).slice(0, 200)}`);
      } catch (cancelError) {
        console.error(`[signup-emails] cancel ${id} for ${userId} failed: ${(cancelError as Error).message}`);
      }
    }),
  );

  const saved = await config.db.auth.admin.updateUserById(userId, {
    app_metadata: { signup_emails: { ...state, unsubscribedAt: new Date().toISOString() } },
  });
  if (saved.error) console.error(`[signup-emails] couldn't mark ${userId} unsubscribed: ${saved.error.message}`);
  return true;
}
