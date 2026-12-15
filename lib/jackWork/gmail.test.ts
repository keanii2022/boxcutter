import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { starterConfig } from './config.ts';
import { disconnectGmail, finishGmail, gmailDeps, gmailStatus, startGmail, type GoogleClient } from './connect.ts';
import { CALENDAR_SCOPES, toOffered } from './calendar.ts';
import { GMAIL_SCOPES, SignedOut, gmailChannel, gmailHeaders, googleAuthUrl, newText, parseAddress, parseAddressList, replyRaw, toInbound, toMailHeader, type GmailMessage } from './gmail.ts';
import { emptyData, memoryStore } from './memoryStore.ts';
import { openToken, sealToken, signState, verifyState } from './secrets.ts';
import { runTick } from './tick.ts';
import type { Drafter, JackItem } from './types.ts';

process.env.JACK_TOKEN_KEY = randomBytes(32).toString('base64');

const OWNER = 'owner-harborline';
const OWNER_EMAIL = 'shop@harborline.example';
const T0 = Date.parse('2026-12-15T10:00:00-08:00');
const client: GoogleClient = { clientId: 'client-id', clientSecret: 'client-secret', redirectUri: 'https://example.com/api/jack-work/google/callback' };

const b64 = (text: string) => Buffer.from(text, 'utf8').toString('base64url');

function gmailMessage(id: string, headers: Record<string, string>, body: string, opts: { labels?: string[]; html?: boolean } = {}): GmailMessage {
  return {
    id,
    threadId: `thread-${id}`,
    labelIds: opts.labels ?? ['INBOX', 'UNREAD'],
    internalDate: String(T0),
    payload: {
      mimeType: 'multipart/alternative',
      headers: Object.entries(headers).map(([name, value]) => ({ name, value })),
      parts: [{ mimeType: opts.html ? 'text/html' : 'text/plain', body: { data: b64(body) } }],
    },
  };
}

/** A pretend Google: answers the handful of URLs Jack calls, and writes down everything it was sent. */
function fakeGoogle(opts: { messages?: GmailMessage[]; sentTo?: string[]; tokenError?: string; scope?: string; busy?: { start: string; end: string }[]; calendarDown?: boolean } = {}) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const http = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    if (url.includes('oauth2.googleapis.com/token')) {
      if (opts.tokenError) return json({ error: opts.tokenError }, 400);
      const grant = new URLSearchParams(String(init?.body)).get('grant_type');
      return json(grant === 'authorization_code'
        ? { access_token: 'access-1', refresh_token: 'refresh-1', scope: opts.scope ?? [...GMAIL_SCOPES, ...CALENDAR_SCOPES].join(' ') }
        : { access_token: 'access-2' });
    }
    if (url.includes('www.googleapis.com/calendar')) {
      if (opts.calendarDown) return json({ error: 'backendError' }, 503);
      if (url.endsWith('/freeBusy')) return json({ calendars: { primary: { busy: opts.busy ?? [] } } });
      if (url.endsWith('/calendars/primary/events')) return json({ id: 'event-1' });
    }
    if (url.includes('oauth2.googleapis.com/revoke')) return json({});
    if (url.endsWith('/profile')) return json({ emailAddress: OWNER_EMAIL });
    if (url.includes('/messages/send')) return json({ id: 'sent-1' });
    if (url.includes('/messages?')) {
      const q = decodeURIComponent(url.split('q=')[1]?.split('&')[0] ?? '');
      if (q.startsWith('in:sent')) return json({ messages: (opts.sentTo ?? []).some((a) => q.includes(a)) ? [{ id: 'x' }] : [] });
      return json({ messages: (opts.messages ?? []).map((m) => ({ id: m.id })) });
    }
    const id = url.match(/\/messages\/([^?/]+)/)?.[1];
    const found = opts.messages?.find((m) => m.id === id);
    return found ? json(found) : json({ error: 'not found' }, 404);
  }) as typeof fetch;
  return { http, calls };
}

async function connectedStore(http: typeof fetch) {
  const store = memoryStore(emptyData());
  await startGmail(store, client, OWNER, { businessName: 'Harborline Bikes', language: 'en' }, T0);
  const result = await finishGmail(store, client, { code: 'code-1', state: signState(OWNER, T0) }, T0, http);
  assert.equal(result, 'connected');
  return store;
}

describe('reading Gmail', () => {
  test('a name and address come out of a From line', () => {
    assert.deepEqual(parseAddress('"Ana Rider" <Ana@Example.com>'), { name: 'Ana Rider', address: 'ana@example.com' });
    assert.deepEqual(parseAddress('leo@example.com'), { name: '', address: 'leo@example.com' });
  });

  test('a contact form reply goes to the customer in Reply-To, not the form', () => {
    const m = gmailMessage('m1', { From: 'Website <noreply@harborline.example>', 'Reply-To': 'Leo Park <leo@example.com>', Subject: 'Quote' }, 'Do you service e-bikes?');
    const inbound = toInbound(m, OWNER_EMAIL);
    assert.equal(inbound?.from, 'leo@example.com');
    assert.equal(inbound?.fromName, 'Leo Park');
    assert.equal(inbound?.body, 'Do you service e-bikes?');
  });

  test('newsletters, auto-replies, no-reply senders and the owner\'s own mail are left alone', () => {
    const base = { From: 'Ana <ana@example.com>', Subject: 'Hi' };
    assert.equal(toInbound(gmailMessage('a', { ...base, 'List-Unsubscribe': '<mailto:x>' }, 'news'), OWNER_EMAIL), null);
    assert.equal(toInbound(gmailMessage('b', { ...base, 'Auto-Submitted': 'auto-replied' }, 'away'), OWNER_EMAIL), null);
    assert.equal(toInbound(gmailMessage('c', { From: 'no-reply@bank.example', Subject: 'Alert' }, 'x'), OWNER_EMAIL), null);
    assert.equal(toInbound(gmailMessage('d', { From: OWNER_EMAIL, Subject: 'note to self' }, 'x'), OWNER_EMAIL), null);
    assert.equal(toInbound(gmailMessage('e', base, 'x', { labels: ['SENT'] }), OWNER_EMAIL), null);
  });

  test('only the new text is kept, and HTML-only mail still reads', () => {
    assert.equal(newText('Sounds good, Thursday works.\n\nOn Mon, Dec 14, 2026 at 9:00 AM Shop <shop@x.com> wrote:\n> old stuff'), 'Sounds good, Thursday works.');
    const html = gmailMessage('h', { From: 'Ana <ana@example.com>', Subject: 'Hi' }, '<p>Can you fix a flat?</p><p>Thanks&nbsp;!</p>', { html: true });
    assert.match(toInbound(html, OWNER_EMAIL)?.body ?? '', /Can you fix a flat\?\n+Thanks !/);
  });
});

describe('writing a reply', () => {
  const decode = (raw: string) => Buffer.from(raw, 'base64url').toString('utf8');

  test('threads onto the original and keeps Spanish characters intact', () => {
    const raw = decode(replyRaw({ fromName: 'Harborline Bikes', fromEmail: OWNER_EMAIL, to: 'ana@example.com', toName: 'Ana', subject: 'Re: Reparación', body: 'Hola Ana,\n¡Claro que sí!', inReplyTo: '<abc@mail>', references: '<root@mail>' }));
    assert.match(raw, /^From: "Harborline Bikes" <shop@harborline\.example>\r\n/);
    assert.match(raw, /\r\nIn-Reply-To: <abc@mail>\r\nReferences: <root@mail> <abc@mail>\r\n/);
    assert.match(raw, /Subject: =\?UTF-8\?B\?/);
    const body = raw.split('\r\n\r\n')[1].replace(/\r\n/g, '');
    assert.equal(Buffer.from(body, 'base64').toString('utf8'), 'Hola Ana,\r\n¡Claro que sí!');
  });

  test('a line break in a name or subject can\'t add a header', () => {
    const raw = decode(replyRaw({ fromName: 'Shop', fromEmail: OWNER_EMAIL, to: 'ana@example.com', toName: 'Ana\r\nBcc: everyone@example.com', subject: 'Hi\nBcc: x@example.com', body: 'ok' }));
    assert.doesNotMatch(raw, /\r\nBcc:/);
  });
});

describe('Gmail connect', () => {
  test('the signed state names the owner, and can\'t be forged or reused late', () => {
    const state = signState(OWNER, T0);
    assert.equal(verifyState(state, T0 + 60_000), OWNER);
    assert.equal(verifyState(state, T0 + 16 * 60_000), null);
    const [payload, mac] = state.split('.');
    const other = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(payload, 'base64url').toString()), o: 'someone-else' })).toString('base64url');
    assert.equal(verifyState(`${other}.${mac}`, T0), null);
    assert.equal(verifyState(state, T0, randomBytes(32).toString('base64')), null);
  });

  test('connecting seals the sign-in and turns Gmail on for that owner only', async () => {
    const { http } = fakeGoogle();
    const store = await connectedStore(http);
    const connection = await store.connection(OWNER, 'gmail');
    assert.equal(connection?.status, 'connected');
    assert.doesNotMatch(connection?.tokenCipher ?? '', /refresh-1/);
    assert.equal(JSON.parse(openToken(connection!.tokenCipher!)).email, OWNER_EMAIL);
    assert.deepEqual((await store.owner(OWNER))?.live, ['gmail']);
    assert.equal((await store.owner(OWNER))?.config.trustLevel, 1);
    assert.equal(await gmailStatus(store, OWNER, true), 'connected');
    assert.equal(await gmailStatus(store, OWNER, false), 'off');
  });

  test('Google is asked for Gmail and the calendar in one sign-in', () => {
    const scope = new URL(googleAuthUrl({ clientId: 'c', redirectUri: 'https://example.com/cb', state: 's' })).searchParams.get('scope')!.split(' ');
    assert.deepEqual(scope, [...GMAIL_SCOPES, ...CALENDAR_SCOPES]);
  });

  test('a sign-in without the calendar boxes keeps Gmail and reads as no-calendar', async () => {
    const { http } = fakeGoogle({ scope: GMAIL_SCOPES.join(' ') });
    const store = await connectedStore(http);
    assert.deepEqual((await store.connection(OWNER, 'gmail'))?.scopes, GMAIL_SCOPES);
    assert.equal(await gmailStatus(store, OWNER, true), 'no-calendar');
    assert.equal(await gmailDeps(store, client).calendar!(OWNER), false);
    assert.deepEqual((await store.owner(OWNER))?.live, ['gmail']);
  });

  test('an unticked box on Google\'s page means no connection, and the half grant is handed back', async () => {
    const { http, calls } = fakeGoogle({ scope: GMAIL_SCOPES[0] });
    const store = memoryStore(emptyData());
    await startGmail(store, client, OWNER, { businessName: 'Harborline Bikes', language: 'en' }, T0);
    assert.equal(await finishGmail(store, client, { code: 'c', state: signState(OWNER, T0) }, T0, http), 'missing');
    assert.ok(calls.some((c) => c.url.includes('/revoke')));
    assert.equal(await store.connection(OWNER, 'gmail'), null);
  });

  test('a cancel on Google\'s page or a bad state changes nothing', async () => {
    const { http } = fakeGoogle();
    const store = memoryStore(emptyData());
    assert.equal(await finishGmail(store, client, { error: 'access_denied', state: signState(OWNER, T0) }, T0, http), 'denied');
    assert.equal(await finishGmail(store, client, { code: 'c', state: 'made.up' }, T0, http), 'expired');
    assert.equal(await store.connection(OWNER, 'gmail'), null);
  });

  test('disconnecting tells Google, forgets the token and stops Jack reading', async () => {
    const { http, calls } = fakeGoogle();
    const store = await connectedStore(http);
    await disconnectGmail(store, OWNER, http);
    assert.ok(calls.some((c) => c.url.includes('/revoke') && String(c.init?.body).includes('refresh-1')));
    assert.equal(await store.connection(OWNER, 'gmail'), null);
    assert.deepEqual((await store.owner(OWNER))?.live, []);
  });
});

describe('Jack on Gmail', () => {
  const drafter: Drafter = { async draft({ message }) { return { body: `Hi ${message.fromName}, happy to help.`, usd: 0.001 }; } };
  const inbox = [
    gmailMessage('new', { From: 'Ana Rider <ana@example.com>', Subject: 'Flat tire', 'Message-ID': '<new@mail>' }, 'Can you fix a flat this week?'),
    gmailMessage('regular', { From: 'Leo Park <leo@example.com>', Subject: 'Tune-up', 'Message-ID': '<regular@mail>' }, 'Same as last time?'),
    gmailMessage('promo', { From: 'Deals <deals@shop.example>', Subject: 'Sale', 'List-Unsubscribe': '<x>' }, 'Buy now'),
  ];

  test('new mail is sorted: a new lead and a regular get drafts, the newsletter is skipped for good', async () => {
    const { http, calls } = fakeGoogle({ messages: inbox, sentTo: ['leo@example.com'] });
    const store = await connectedStore(http);
    const gmail = gmailChannel({ ...gmailDeps(store, client, http), now: () => T0 });
    const first = await runTick({ store, channels: { gmail }, drafter, now: T0 });
    assert.equal(first.drafted, 2);
    const items = await store.items(OWNER);
    assert.match(items.find((i) => i.to === 'ana@example.com')!.why, /^New lead/);
    assert.match(items.find((i) => i.to === 'leo@example.com')!.why, /emailed them before/);
    assert.ok(await store.wasSeen(OWNER, 'gmail', 'promo'));

    const fullReads = () => calls.filter((c) => /format=full/.test(c.url)).length;
    const before = fullReads();
    const again = await runTick({ store, channels: { gmail: gmailChannel({ ...gmailDeps(store, client, http), now: () => T0 }) }, drafter, now: T0 + 15 * 60_000 });
    assert.equal(again.drafted, 0);
    assert.equal(fullReads(), before, 'mail Jack already handled is not loaded again');
  });

  test('Jack never looks at mail from before the owner connected', async () => {
    const { http, calls } = fakeGoogle({ messages: [] });
    const store = await connectedStore(http);
    await runTick({ store, channels: { gmail: gmailChannel({ ...gmailDeps(store, client, http), now: () => T0 + 60_000 }) }, drafter, now: T0 + 60_000 });
    const list = calls.find((c) => c.url.includes('/messages?q=in%3Ainbox'))!;
    assert.match(decodeURIComponent(list.url), new RegExp(`after:${Math.floor(T0 / 1000)} `));
  });

  test('an approved reply goes out from the owner\'s Gmail, in the same thread', async () => {
    const { http, calls } = fakeGoogle({ messages: inbox });
    const store = await connectedStore(http);
    const gmail = gmailChannel({ ...gmailDeps(store, client, http), now: () => T0 });
    const item: JackItem = {
      id: `${OWNER}:gmail:earlier`, ownerId: OWNER, channel: 'gmail', status: 'queued', to: 'ana@example.com', toName: 'Ana Rider',
      subject: 'Re: Flat tire', body: 'Yes, bring it by.', why: '', replyTo: 'new', createdAt: T0, updatedAt: T0,
      sendAt: T0, approvedBy: { by: 'owner' }, sentAt: null, note: null,
    };
    await store.saveItem(item);
    const result = await runTick({ store, channels: { gmail }, drafter, now: T0 + 60_000 });
    assert.deepEqual(result.errors, []);
    assert.equal(result.sent, 1);
    const send = calls.find((c) => c.url.endsWith('/messages/send'))!;
    const payload = JSON.parse(String(send.init?.body)) as { raw: string; threadId: string };
    assert.equal(payload.threadId, 'thread-new');
    assert.match(Buffer.from(payload.raw, 'base64url').toString('utf8'), /In-Reply-To: <new@mail>/);
    assert.equal((send.init?.headers as Record<string, string>).Authorization, 'Bearer access-2');
  });

  describe('with the calendar', () => {
    const WED_9 = 'Wednesday, December 16 at 9:00 AM';
    const THU_1 = 'Thursday, December 17 at 1:00 PM';
    const calendarCalls = (calls: { url: string; init?: RequestInit }[]) => calls.filter((c) => c.url.includes('/calendar/'));
    const queued = (body: string): JackItem => ({
      id: `${OWNER}:gmail:earlier`, ownerId: OWNER, channel: 'gmail', status: 'queued', to: 'ana@example.com', toName: 'Ana Rider',
      subject: 'Re: Flat tire', body, why: '', replyTo: 'new', createdAt: T0, updatedAt: T0,
      sendAt: T0 + 5 * 60_000, approvedBy: { by: 'owner' }, sentAt: null, note: null,
    });

    test('a draft is handed real open times; nothing is put on the calendar yet', async () => {
      const { http, calls } = fakeGoogle({ messages: inbox, busy: [{ start: '2026-12-16T17:00:00Z', end: '2026-12-16T18:00:00Z' }] });
      const store = await connectedStore(http);
      const offered: string[][] = [];
      const listening: Drafter = { async draft({ message }) { offered.push((message.openSlots ?? []).map((s) => s.labels.en)); return { body: 'ok', usd: 0 }; } };
      await runTick({ store, channels: { gmail: gmailChannel({ ...gmailDeps(store, client, http), now: () => T0 }) }, drafter: listening, now: T0 });
      assert.deepEqual(offered[0], ['Wednesday, December 16 at 10:00 AM', THU_1, 'Friday, December 18 at 9:00 AM']);
      const kept = (await store.items(OWNER))[0].offered!;
      assert.deepEqual(kept.map((s) => [s.labels.en, s.labels.es]).at(1), [THU_1, 'jueves 17 de diciembre a la 1:00 p.m.'], 'the draft keeps the times as data, in both languages');
      const freeBusy = JSON.parse(String(calendarCalls(calls)[0].init?.body)) as { timeZone: string; items: { id: string }[] };
      assert.equal(freeBusy.timeZone, 'America/Los_Angeles');
      assert.ok(!calls.some((c) => c.url.endsWith('/events')));
    });

    test('an owner connected before the calendar still gets drafts, just without times', async () => {
      const { http, calls } = fakeGoogle({ messages: inbox, scope: GMAIL_SCOPES.join(' ') });
      const store = await connectedStore(http);
      const offered: unknown[] = [];
      const listening: Drafter = { async draft({ message }) { offered.push(message.openSlots); return { body: 'ok', usd: 0 }; } };
      const result = await runTick({ store, channels: { gmail: gmailChannel({ ...gmailDeps(store, client, http), now: () => T0 }) }, drafter: listening, now: T0 });
      assert.equal(result.drafted, 2);
      assert.deepEqual(offered, [undefined, undefined]);
      assert.ok((await store.items(OWNER)).every((i) => i.offered === undefined));
      assert.deepEqual(calendarCalls(calls), []);
    });

    test('once the approved reply goes out, the times it still offers are held, skipping any taken meanwhile', async () => {
      const { http, calls } = fakeGoogle({ messages: inbox, busy: [{ start: '2026-12-16T17:00:00Z', end: '2026-12-16T18:00:00Z' }] });
      const store = await connectedStore(http);
      await store.saveItem(queued(`Hi Ana, we could do ${WED_9} or ${THU_1.toLowerCase()}. Which works?`));
      const result = await runTick({ store, channels: { gmail: gmailChannel({ ...gmailDeps(store, client, http), now: () => T0 + 6 * 60_000 }) }, drafter, now: T0 + 6 * 60_000 });
      assert.equal(result.sent, 1);
      const sentAt = calls.findIndex((c) => c.url.endsWith('/messages/send'));
      const holds = calls.map((c, i) => ({ ...c, i })).filter((c) => c.url.endsWith('/calendars/primary/events'));
      assert.equal(holds.length, 1);
      assert.ok(holds[0].i > sentAt, 'held after the mail went out');
      const event = JSON.parse(String(holds[0].init?.body)) as { summary: string; status: string; start: { dateTime: string } };
      assert.equal(event.summary, 'Held for Ana Rider');
      assert.equal(event.status, 'tentative');
      assert.equal(event.start.dateTime, '2026-12-17T21:00:00.000Z');
      const sent = (await store.items(OWNER)).find((i) => i.id === `${OWNER}:gmail:earlier`)!;
      assert.deepEqual(sent.holds?.map((h) => [h.labels.en, h.outcome]), [[WED_9, 'taken'], [THU_1, 'held']]);
    });

    test('kept times are held when the reply went out in Spanish and reworded, and a deleted one is not', async () => {
      const { http, calls } = fakeGoogle({ messages: inbox });
      const store = await connectedStore(http);
      const offered = [Date.parse('2026-12-16T17:00:00Z'), Date.parse('2026-12-17T21:00:00Z')].map((start) => toOffered({ start, end: start + 60 * 60_000 }, 'America/Los_Angeles'));
      await store.saveItem({ ...queued('Hola Ana, ¿le queda el jueves 17 de diciembre a la 1 p.m.?'), offered });
      await runTick({ store, channels: { gmail: gmailChannel({ ...gmailDeps(store, client, http), now: () => T0 + 6 * 60_000 }) }, drafter, now: T0 + 6 * 60_000 });
      const events = calls.filter((c) => c.url.endsWith('/calendars/primary/events'));
      assert.deepEqual(events.map((c) => (JSON.parse(String(c.init?.body)) as { start: { dateTime: string } }).start.dateTime), ['2026-12-17T21:00:00.000Z']);
      assert.deepEqual((await store.items(OWNER)).find((i) => i.id === `${OWNER}:gmail:earlier`)!.holds?.map((h) => h.outcome), ['held']);
    });

    test('a calendar that\'s down never stops or repeats the send, and the owner is told', async () => {
      const { http, calls } = fakeGoogle({ messages: inbox, calendarDown: true });
      const store = await connectedStore(http);
      await store.saveItem(queued(`Hi Ana, ${WED_9} works.`));
      const gmail = gmailChannel({ ...gmailDeps(store, client, http), now: () => T0 + 6 * 60_000 });
      const result = await runTick({ store, channels: { gmail }, drafter, now: T0 + 6 * 60_000 });
      assert.deepEqual(result.errors, []);
      assert.equal(result.sent, 1);
      await runTick({ store, channels: { gmail }, drafter, now: T0 + 20 * 60_000 });
      assert.equal(calls.filter((c) => c.url.endsWith('/messages/send')).length, 1, 'sent once, across two ticks');
      const sent = (await store.items(OWNER)).find((i) => i.id === `${OWNER}:gmail:earlier`)!;
      assert.equal(sent.status, 'sent');
      assert.deepEqual(sent.holds?.map((h) => [h.labels.en, h.outcome]), [[WED_9, 'failed']]);
    });
  });

  test('when Google signs Jack out, Gmail is marked for a reconnect and he stops trying', async () => {
    const ok = fakeGoogle();
    const store = await connectedStore(ok.http);
    const dead = fakeGoogle({ tokenError: 'invalid_grant' });
    const gmail = gmailChannel({ ...gmailDeps(store, client, dead.http), now: () => T0 });
    const owner = (await store.owner(OWNER))!;
    await assert.rejects(gmail.fetchNew(owner, async () => false), SignedOut);
    assert.equal((await store.connection(OWNER, 'gmail'))?.status, 'expired');
    assert.equal(await gmailStatus(store, OWNER, true), 'expired');
    assert.deepEqual((await store.owner(OWNER))?.live, []);
  });

  test('a tampered or foreign sealed token reads as not connected', async () => {
    const store = memoryStore(emptyData());
    await store.saveOwner({ ownerId: OWNER, config: starterConfig(OWNER, 'Harborline Bikes'), live: ['gmail'] });
    await store.saveConnection({ ownerId: OWNER, account: 'gmail', status: 'connected', tokenCipher: sealToken('{}', randomBytes(32).toString('base64')), scopes: [] });
    assert.equal(await gmailDeps(store, client).account(OWNER), null);
  });
});

describe('headers for the sweep', () => {
  test('an address list splits on commas, but not inside a quoted name', () => {
    assert.deepEqual(parseAddressList('"Park, Leo" <Leo@example.com>, ana@example.com, not an address'), [
      { name: 'Park, Leo', address: 'leo@example.com' },
      { name: '', address: 'ana@example.com' },
    ]);
  });

  test('sent and received mail both come back as headers, newsletters marked', () => {
    const out = toMailHeader(gmailMessage('s1', { From: OWNER_EMAIL, To: 'Ana <ana@example.com>, noreply@bank.example', Cc: 'leo@example.com', Subject: 'Estimate' }, 'x', { labels: ['SENT'] }));
    assert.equal(out.sent, true);
    assert.deepEqual(out.to.map((a) => a.address), ['ana@example.com', 'leo@example.com']);
    assert.equal(out.at, T0);
    const news = toMailHeader(gmailMessage('n1', { From: 'News <news@shop.example>', 'List-Unsubscribe': '<mailto:x>' }, 'x'));
    assert.equal(news.automated, true);
    assert.equal(news.sent, false);
  });

  test('reads metadata only, within the window and the cap, and never writes', async () => {
    const messages = [
      gmailMessage('r1', { From: 'Ana <ana@example.com>', Subject: 'Flat tire' }, 'private body'),
      gmailMessage('s1', { From: OWNER_EMAIL, To: 'ana@example.com', Subject: 'Re: Flat tire' }, 'private body', { labels: ['SENT'] }),
    ];
    const { http, calls } = fakeGoogle({ messages });
    const store = await connectedStore(http);
    const after = T0 - 90 * 24 * 60 * 60_000;
    const result = await gmailHeaders(gmailDeps(store, client, http)).recent(OWNER, { after, max: 300 });
    assert.equal(result.email, OWNER_EMAIL);
    assert.deepEqual(result.mail.map((m) => [m.id, m.sent]), [['r1', false], ['s1', true]]);
    const gmailCalls = calls.filter((c) => c.url.includes('gmail.googleapis.com') && c.url.includes('/messages'));
    const list = decodeURIComponent(gmailCalls[0].url);
    assert.match(list, new RegExp(`after:${Math.floor(after / 1000)} `));
    assert.match(list, /maxResults=300/);
    for (const c of gmailCalls.slice(1)) assert.match(c.url, /format=metadata/);
    assert.ok(gmailCalls.every((c) => !c.init?.method || c.init.method === 'GET'));
  });
});
