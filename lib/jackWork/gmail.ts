import { isPlainAddress } from './address.ts';
import { CALENDAR_SCOPES, calendarApi, candidateSlots, holdOffered, offerTimes } from './calendar.ts';
import type { Channel, Inbound, InboundKind, JackItem, OfferedSlot, Owner, SlotHold } from './types.ts';

// Gmail through Google's REST API with plain fetch: two endpoints and a token refresh don't need Google's SDK.

const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me';
export const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const GOOGLE_REVOKE_URL = 'https://oauth2.googleapis.com/revoke';

/** Read new mail, send the replies the owner OKs. Nothing else: no delete, no settings. */
export const GMAIL_SCOPES = ['https://www.googleapis.com/auth/gmail.readonly', 'https://www.googleapis.com/auth/gmail.send'];

/** How far back Jack looks on any one check, and never before the owner connected. */
export const LOOKBACK_MS = 2 * 24 * 60 * 60_000;
const MAX_PER_CHECK = 15;
const BODY_LIMIT = 8000;

export function googleAuthUrl(opts: { clientId: string; redirectUri: string; state: string; loginHint?: string }) {
  const params = new URLSearchParams({
    client_id: opts.clientId,
    redirect_uri: opts.redirectUri,
    response_type: 'code',
    scope: [...GMAIL_SCOPES, ...CALENDAR_SCOPES].join(' '),
    // Offline + consent every time, or Google skips the refresh token on a reconnect.
    access_type: 'offline',
    prompt: 'consent',
    state: opts.state,
  });
  if (opts.loginHint) params.set('login_hint', opts.loginHint);
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

/** Google's granular consent lets people untick a box, so the grant is checked, not assumed. */
export const hasGmailScopes = (granted: string) => GMAIL_SCOPES.every((s) => granted.split(' ').includes(s));

/** What's stored (sealed) per Gmail connection. */
export interface GmailAccount {
  refreshToken: string;
  email: string;
  /** When the owner connected: mail from before then is never drafted. */
  since: number;
}

/** Google said the sign-in is dead: revoked, password changed, or the 7-day limit on apps still in testing. */
export class SignedOut extends Error {
  constructor() { super('Gmail sign-in expired'); }
}

// ---- Reading a message ----

type Part = { mimeType?: string; filename?: string; body?: { data?: string; size?: number }; parts?: Part[]; headers?: Header[] };
type Header = { name: string; value: string };
export type GmailMessage = { id: string; threadId: string; labelIds?: string[]; internalDate?: string; payload?: Part };

const header = (headers: Header[] | undefined, name: string) =>
  headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? '';

const fromBase64Url = (data: string) => Buffer.from(data, 'base64url').toString('utf8');

const NAMED = /^(?:"((?:[^"\\]|\\.)*)"|([^"<]*?))\s*<([^<>]*)>\s*(?:\([^()]*\))?$/;
const COMMENTED = /^(\S+)\s*\(([^()]*)\)$/;

/**
 * `"Ana Rider" <ana@x.com>`, `ana@x.com (Ana Rider)` or `ana@x.com` → name and lower-case address.
 * Anything else falls back to the last `<plain address>` in it, or the raw text for callers to reject.
 */
export function parseAddress(value: string): { name: string; address: string } {
  const text = value.trim();
  const named = text.match(NAMED);
  if (named) {
    const name = named[1] !== undefined ? named[1].replace(/\\(.)/g, '$1') : named[2];
    return { name: name.trim(), address: named[3].trim().toLowerCase() };
  }
  const commented = text.match(COMMENTED);
  if (commented) return { name: commented[2].trim(), address: commented[1].toLowerCase() };
  const bracketed = [...text.matchAll(/<([^<>]*)>/g)].map((m) => m[1].trim()).filter(isPlainAddress).at(-1);
  return bracketed ? { name: '', address: bracketed.toLowerCase() } : { name: '', address: text.toLowerCase() };
}

function findPart(part: Part | undefined, mime: string): Part | undefined {
  if (!part) return undefined;
  if (part.mimeType === mime && !part.filename && part.body?.data) return part;
  for (const child of part.parts ?? []) {
    const found = findPart(child, mime);
    if (found) return found;
  }
  return undefined;
}

const stripHtml = (html: string) =>
  html
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>|<\/(p|div|li|tr|h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n');

/** The new text only: quoted history below "On … wrote:" or ">" lines is dropped. */
export function newText(body: string) {
  const lines = body.replace(/\r\n/g, '\n').split('\n');
  const cut = lines.findIndex((line, i) => /^On .+wrote:\s*$/.test(line) || (/^>/.test(line) && lines.slice(i).every((l) => !l.trim() || /^>/.test(l))));
  return (cut === -1 ? lines : lines.slice(0, cut)).join('\n').trim().slice(0, BODY_LIMIT);
}

export function messageBody(payload: Part | undefined) {
  const plain = findPart(payload, 'text/plain');
  if (plain?.body?.data) return newText(fromBase64Url(plain.body.data));
  const html = findPart(payload, 'text/html');
  return html?.body?.data ? newText(stripHtml(fromBase64Url(html.body.data))) : '';
}

const NO_REPLY = /^(no-?reply|do-?not-?reply|notifications?|mailer-daemon|postmaster|bounce)/i;

const isNoReplyAddress =(address: string) => NO_REPLY.test(address.split('@')[0] ?? '');

/** Mail no person is waiting on: newsletters, receipts, alerts, auto-replies. Jack leaves those alone. */
export function isAutomated(headers: Header[] | undefined, replyAddress: string) {
  if (header(headers, 'List-Unsubscribe') || header(headers, 'List-Id')) return true;
  if (/bulk|list|junk/i.test(header(headers, 'Precedence'))) return true;
  const auto = header(headers, 'Auto-Submitted');
  if (auto && auto.toLowerCase() !== 'no') return true;
  return isNoReplyAddress(replyAddress);
}

// ---- Headers only, for the inbox sweep ----

export type Address = { name: string; address: string };

/** One message as the sweep sees it: who, when, which way, the subject. No body. */
export interface MailHeader {
  id: string;
  threadId: string;
  at: number;
  /** The owner sent it. */
  sent: boolean;
  from: Address;
  replyTo: Address | null;
  /** To and Cc together, no-reply addresses left out. */
  to: Address[];
  subject: string;
  automated: boolean;
}

const SWEEP_HEADERS = ['From', 'To', 'Cc', 'Reply-To', 'Subject', 'List-Unsubscribe', 'List-Id', 'Precedence', 'Auto-Submitted'];

/** `Ana <ana@x.com>, "Park, Leo" <leo@x.com>` → each address; commas inside quotes or comments don't split. */
export function parseAddressList(value: string): Address[] {
  return (value.match(/("(?:[^"\\]|\\.)*"|<[^>]*>|\([^)]*\)|[^,])+/g) ?? [])
    .map(parseAddress)
    .filter((a) => isPlainAddress(a.address));
}

/** Reply-To may list several people; Jack only ever answers the first, and never a malformed one. */
const firstReplyTo = (headers: Header[] | undefined): Address | null => parseAddressList(header(headers, 'Reply-To'))[0] ?? null;

export function toMailHeader(message: GmailMessage): MailHeader {
  const headers = message.payload?.headers;
  const from = parseAddress(header(headers, 'From'));
  const replyTo = firstReplyTo(headers);
  return {
    id: message.id,
    threadId: message.threadId,
    at: Number(message.internalDate) || 0,
    sent: (message.labelIds ?? []).includes('SENT'),
    from,
    replyTo,
    to: [...parseAddressList(header(headers, 'To')), ...parseAddressList(header(headers, 'Cc'))].filter((a) => !isNoReplyAddress(a.address)),
    subject: header(headers, 'Subject'),
    automated: isAutomated(headers, (replyTo ?? from).address),
  };
}

/**
 * A Gmail message as Jack sees it, or null when it isn't one a person wrote to the owner.
 * Contact forms send from a no-reply address with the customer in Reply-To, so Reply-To wins.
 */
export function toInbound(message: GmailMessage, ownerEmail: string): Omit<Inbound, 'kind'> | null {
  const labels = message.labelIds ?? [];
  if (!labels.includes('INBOX') || labels.includes('SENT') || labels.includes('DRAFT') || labels.includes('SPAM')) return null;
  const headers = message.payload?.headers;
  const from = parseAddress(header(headers, 'From'));
  const to = firstReplyTo(headers) ?? from;
  if (!isPlainAddress(to.address) || to.address === ownerEmail.toLowerCase()) return null;
  if (isAutomated(headers, to.address)) return null;
  return {
    id: message.id,
    channel: 'gmail',
    from: to.address,
    fromName: to.name || from.name || to.address.split('@')[0],
    subject: header(headers, 'Subject'),
    body: messageBody(message.payload),
    at: Number(message.internalDate) || 0,
  };
}

// ---- Writing a reply ----

const encodeWord = (text: string) => (/^[\x20-\x7e]*$/.test(text) ? text : `=?UTF-8?B?${Buffer.from(text, 'utf8').toString('base64')}?=`);
// A header value can't carry a line break (or any control character), or it could add headers of its own.
// eslint-disable-next-line no-control-regex
const oneLine = (text: string) => text.replace(/[\x00-\x1f\x7f]+/g, ' ').trim();

/**
 * The reply as Gmail's `raw`: an RFC 2822 message, base64url. Callers check `to` with isPlainAddress first;
 * anything else is left out of the header, so Gmail refuses the mail rather than sending it somewhere else.
 */
export function replyRaw(opts: { fromName: string; fromEmail: string; to: string; toName: string; subject: string; body: string; inReplyTo?: string; references?: string }) {
  const mailbox = (address: string) => (isPlainAddress(address) ? address : '');
  // A backslash would escape the closing quote of the display name.
  const name = (text: string) => encodeWord(oneLine(text).replace(/"/g, "'").replace(/\\/g, ''));
  const lines = [
    `From: "${name(opts.fromName)}" <${mailbox(opts.fromEmail)}>`,
    `To: ${opts.toName ? `"${name(opts.toName)}" ` : ''}<${mailbox(opts.to)}>`,
    `Subject: ${encodeWord(oneLine(opts.subject))}`,
    ...(opts.inReplyTo ? [`In-Reply-To: ${oneLine(opts.inReplyTo)}`, `References: ${oneLine([opts.references, opts.inReplyTo].filter(Boolean).join(' '))}`] : []),
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(opts.body.replace(/\r?\n/g, '\r\n'), 'utf8').toString('base64').replace(/.{76}/g, '$&\r\n'),
  ];
  return Buffer.from(lines.join('\r\n'), 'utf8').toString('base64url');
}

// ---- The channel ----

export interface GmailDeps {
  /** The owner's stored connection, or null if Gmail isn't connected. */
  account(ownerId: string): Promise<GmailAccount | null>;
  /** Called once when Google refuses the refresh token, so the portal can ask for a reconnect. */
  signedOut(ownerId: string): Promise<void>;
  /** True when the same Google sign-in also gave the calendar scopes. */
  calendar?(ownerId: string): Promise<boolean>;
  clientId: string;
  clientSecret: string;
  fetch?: typeof fetch;
  now?: () => number;
}

/** A signed-in Gmail API for one run: refreshes the access token once per owner and marks dead sign-ins. */
function gmailApi(deps: GmailDeps) {
  const http = deps.fetch ?? fetch;
  // One access token per owner per run: they last an hour, a run takes seconds.
  const tokens = new Map<string, Promise<{ token: string; email: string; since: number }>>();

  async function refresh(ownerId: string) {
    const account = await deps.account(ownerId);
    if (!account) throw new Error('Gmail is not connected');
    const res = await http(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: deps.clientId, client_secret: deps.clientSecret, refresh_token: account.refreshToken, grant_type: 'refresh_token' }),
    });
    const body = (await res.json().catch(() => ({}))) as { access_token?: string; error?: string };
    if (body.error === 'invalid_grant') {
      await deps.signedOut(ownerId);
      throw new SignedOut();
    }
    if (!res.ok || !body.access_token) throw new Error(`Google token refresh failed (${res.status})`);
    return { token: body.access_token, email: account.email, since: account.since };
  }

  const session = (ownerId: string) => {
    let pending = tokens.get(ownerId);
    if (!pending) {
      pending = refresh(ownerId);
      tokens.set(ownerId, pending);
      pending.catch(() => tokens.delete(ownerId));
    }
    return pending;
  };

  async function api<T>(ownerId: string, path: string, init?: RequestInit): Promise<T> {
    const { token } = await session(ownerId);
    const res = await http(`${GMAIL}${path}`, { ...init, headers: { ...init?.headers, Authorization: `Bearer ${token}` } });
    if (res.status === 401) {
      await deps.signedOut(ownerId);
      throw new SignedOut();
    }
    if (!res.ok) throw new Error(`Gmail ${path.split('?')[0]} failed (${res.status})`);
    return (await res.json()) as T;
  }

  return { http, session, api };
}

/** How many messages the sweep asks Google about at once: well under Gmail's per-user rate limit. */
const SWEEP_PARALLEL = 10;

/** Read-only and headers only: the sweep never opens a body and never writes. */
export function gmailHeaders(deps: GmailDeps) {
  const { session, api } = gmailApi(deps);
  return {
    /** The newest `max` messages after `after` (ms), sent and received, with chats, spam and promotions left out. */
    async recent(ownerId: string, opts: { after: number; max: number }): Promise<{ email: string; mail: MailHeader[]; capped: boolean }> {
      const { email } = await session(ownerId);
      const q = encodeURIComponent(`after:${Math.floor(opts.after / 1000)} -in:chats -category:promotions -category:social -category:updates -category:forums`);
      const list = await api<{ messages?: { id: string }[]; nextPageToken?: string }>(ownerId, `/messages?q=${q}&maxResults=${opts.max}`);
      const ids = (list.messages ?? []).slice(0, opts.max).map((m) => m.id);
      const fields = SWEEP_HEADERS.map((h) => `metadataHeaders=${h}`).join('&');
      const mail: MailHeader[] = [];
      for (let i = 0; i < ids.length; i += SWEEP_PARALLEL) {
        const batch = await Promise.all(ids.slice(i, i + SWEEP_PARALLEL).map((id) => api<GmailMessage>(ownerId, `/messages/${id}?format=metadata&${fields}`)));
        mail.push(...batch.map(toMailHeader));
      }
      return { email, mail, capped: Boolean(list.nextPageToken) };
    },
  };
}

export function gmailChannel(deps: GmailDeps): Channel {
  const { http, session, api } = gmailApi(deps);
  const now = deps.now ?? Date.now;

  // "Written to before" = the owner has sent this address mail. Enough to tell a regular from someone new.
  async function kindOf(ownerId: string, address: string): Promise<InboundKind> {
    const q = encodeURIComponent(`in:sent to:${address}`);
    const found = await api<{ messages?: unknown[] }>(ownerId, `/messages?q=${q}&maxResults=1`);
    return found.messages?.length ? 'customer' : 'lead';
  }

  const calendarFor = async (ownerId: string) =>
    (await deps.calendar?.(ownerId)) ? calendarApi(async () => (await session(ownerId)).token, http) : null;

  // A calendar that can't be read just means a reply without times; the mail still gets drafted.
  async function openSlots(owner: Owner): Promise<OfferedSlot[]> {
    const calendar = await calendarFor(owner.ownerId);
    if (!calendar) return [];
    return offerTimes(calendar, { now: now(), timeZone: owner.config.quietHours.timeZone }).catch(() => []);
  }

  async function holdTimes(owner: Owner, item: JackItem): Promise<SlotHold[]> {
    const timeZone = owner.config.quietHours.timeZone;
    const calendar = await calendarFor(owner.ownerId).catch(() => null);
    const slots = item.offered ?? (calendar ? candidateSlots(item.createdAt, timeZone) : []);
    return holdOffered(calendar, { slots, body: item.body, now: now(), timeZone, language: owner.config.language, who: item.toName });
  }

  return {
    id: 'gmail',
    async fetchNew(owner: Owner, isSeen) {
      const { email, since } = await session(owner.ownerId);
      const after = Math.floor(Math.max(since, now() - LOOKBACK_MS) / 1000);
      const q = encodeURIComponent(`in:inbox after:${after} -category:promotions -category:social -category:updates -category:forums -from:me`);
      const list = await api<{ messages?: { id: string }[] }>(owner.ownerId, `/messages?q=${q}&maxResults=${MAX_PER_CHECK}`);
      const out: Inbound[] = [];
      for (const { id } of list.messages ?? []) {
        if (await isSeen(id)) continue;
        const message = await api<GmailMessage>(owner.ownerId, `/messages/${id}?format=full`);
        const inbound = toInbound(message, email);
        // Automated mail is passed on as "other" so it's marked seen and never fetched again.
        out.push(inbound
          ? { ...inbound, kind: await kindOf(owner.ownerId, inbound.from) }
          : { id, channel: 'gmail', from: '', fromName: '', subject: '', body: '', at: Number(message.internalDate) || 0, kind: 'other' });
      }
      if (!out.some((m) => m.kind !== 'other')) return out;
      const slots = await openSlots(owner);
      return slots.length ? out.map((m) => (m.kind === 'other' ? m : { ...m, openSlots: slots })) : out;
    },
    async send(owner: Owner, item: JackItem) {
      if (!isPlainAddress(item.to)) throw new Error('Not a single plain email address');
      const { email } = await session(owner.ownerId);
      let threadId: string | undefined;
      let inReplyTo: string | undefined;
      let references: string | undefined;
      if (item.replyTo) {
        const original = await api<GmailMessage>(owner.ownerId, `/messages/${item.replyTo}?format=metadata&metadataHeaders=Message-ID&metadataHeaders=References`);
        threadId = original.threadId;
        inReplyTo = header(original.payload?.headers, 'Message-ID') || undefined;
        references = header(original.payload?.headers, 'References') || undefined;
      }
      const raw = replyRaw({ fromName: owner.config.businessName, fromEmail: email, to: item.to, toName: item.toName, subject: item.subject, body: item.body, inReplyTo, references });
      await api(owner.ownerId, '/messages/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(threadId ? { raw, threadId } : { raw }),
      });

      // Mail is out, so a failed hold must not throw: the tick would put the reply back and send it twice.
      return { holds: await holdTimes(owner, item).catch(() => []) };
    },
  };
}
