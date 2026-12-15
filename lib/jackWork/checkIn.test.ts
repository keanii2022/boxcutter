import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { localDayAndTime, runCheckIn, type CheckInDeps, type CheckInMail, type CheckInProfile } from './checkIn.ts';
import { MAX_LISTED } from './checkInCopy.ts';
import { starterConfig } from './config.ts';
import { emptyData, memoryStore } from './memoryStore.ts';
import { dropInTestInbox, testInbox } from './testInbox.ts';
import { runTick } from './tick.ts';
import type { Drafter, JackItem, JackStore, Owner } from './types.ts';

const OWNER = 'owner-harborline';
const HOUR = 3_600_000;
// Pacific: 7:45am, just before an 8:00 check-in, and the same moment in UTC is already 3:45pm.
const BEFORE = Date.parse('2026-12-15T07:45:00-08:00');
const AFTER = Date.parse('2026-12-15T08:05:00-08:00');
const UNSUB = 'https://example.test/unsubscribe?u=owner';

interface Sent { mail: CheckInMail; subject: string; html: string; text: string }

function fakeSender(options: { fail?: boolean } = {}) {
  const sent: Sent[] = [];
  const send = async (mail: CheckInMail) => {
    if (options.fail) throw new Error('mail service down');
    sent.push({ mail, ...mail.render(UNSUB) });
  };
  return { sent, send };
}

const profile = (overrides: Partial<CheckInProfile> = {}): CheckInProfile => ({
  email: 'owner@harborline.example', firstName: 'Dana', morningAt: '08:00', unsubscribed: false, ...overrides,
});

async function setup(options: { language?: 'en' | 'es'; paused?: boolean } = {}) {
  const store = memoryStore();
  const config = { ...starterConfig(OWNER, 'Harborline Bikes'), language: options.language ?? 'en', paused: options.paused ?? false };
  const owner: Owner = { ownerId: OWNER, config, live: ['test-inbox'] };
  await store.saveOwner(owner);
  return { store, owner };
}

let itemCount = 0;
async function waitingItem(store: JackStore, toName: string, extra: Partial<JackItem> = {}) {
  itemCount++;
  await store.saveItem({
    id: `${OWNER}:test-inbox:m${itemCount}`, ownerId: OWNER, channel: 'test-inbox', status: 'waiting', to: `${toName.split(' ')[0].toLowerCase()}@example.com`,
    toName, subject: 'Re: Flat tire', body: 'Thanks for reaching out!', why: '', replyTo: `m${itemCount}`, createdAt: BEFORE - itemCount * HOUR,
    updatedAt: BEFORE, sendAt: null, approvedBy: null, sentAt: null, note: null, ...extra,
  });
}

const deps = (send: CheckInDeps['send'], who: CheckInProfile | null = profile()): CheckInDeps => ({ profile: async () => who, send });

describe('Morning check-in', () => {
  test('local day and time follow the owner, not the server', () => {
    assert.deepEqual(localDayAndTime(Date.parse('2026-12-16T05:30:00Z'), 'America/Los_Angeles'), { day: '2026-12-15', time: '21:30' });
    assert.deepEqual(localDayAndTime(Date.parse('2026-12-16T05:30:00Z'), 'UTC'), { day: '2026-12-16', time: '05:30' });
  });

  test('waits for the chosen time, then sends one email listing what needs them, leads first', async () => {
    const { store, owner } = await setup();
    await waitingItem(store, 'Ana Rider', { kind: 'customer' });
    await waitingItem(store, 'Marco Diaz', { kind: 'lead' });
    await waitingItem(store, 'Sam Lee', { body: '' });
    await waitingItem(store, 'Old Send', { status: 'sent' });
    const { sent, send } = fakeSender();

    assert.equal(await runCheckIn(store, deps(send), owner, BEFORE), 'not-yet');
    assert.equal(sent.length, 0);

    assert.equal(await runCheckIn(store, deps(send), owner, AFTER), 'sent');
    assert.equal(sent.length, 1);
    const [{ mail, subject, html, text }] = sent;
    assert.equal(mail.to, 'owner@harborline.example');
    assert.equal(mail.idempotencyKey, `jack-checkin-${OWNER}-2026-12-15`);
    assert.equal(subject, '3 things need you this morning');
    assert.match(text, /Good morning, Dana\./);
    assert.ok(text.indexOf('Marco Diaz: New lead') < text.indexOf('Ana Rider: Wrote in'));
    assert.match(text, /Sam Lee: Wrote in\. This one is yours to write\./);
    assert.doesNotMatch(text, /Old Send/);
    assert.match(text, /https:\/\/boxcuttersf\.com\/portal/);
    assert.ok(text.includes(UNSUB) && html.includes(UNSUB));
    assert.doesNotMatch(text + html, /\bAI\b/);
  });

  test('at most once per local day, even across overlapping ticks; the next day sends again', async () => {
    const { store, owner } = await setup();
    await waitingItem(store, 'Marco Diaz', { kind: 'lead' });
    const { sent, send } = fakeSender();
    const results = await Promise.all([runCheckIn(store, deps(send), owner, AFTER), runCheckIn(store, deps(send), owner, AFTER + 60_000)]);
    assert.deepEqual(results.sort(), ['done-today', 'sent']);
    assert.equal(await runCheckIn(store, deps(send), owner, AFTER + 6 * HOUR), 'done-today');
    assert.equal(sent.length, 1);
    assert.equal(await runCheckIn(store, deps(send), owner, AFTER + 24 * HOUR), 'sent');
    assert.equal(sent.length, 2);
  });

  test('nothing waiting means no email, and nothing late that day either', async () => {
    const { store, owner } = await setup();
    const { sent, send } = fakeSender();
    assert.equal(await runCheckIn(store, deps(send), owner, AFTER), 'nothing');
    await waitingItem(store, 'Marco Diaz', { kind: 'lead' });
    assert.equal(await runCheckIn(store, deps(send), owner, AFTER + 6 * HOUR), 'done-today');
    assert.equal(sent.length, 0);
  });

  test('respects unsubscribe, a paused Jack, and owners without a real account', async () => {
    const { store, owner } = await setup();
    await waitingItem(store, 'Marco Diaz', { kind: 'lead' });
    const { sent, send } = fakeSender();
    assert.equal(await runCheckIn(store, deps(send, profile({ unsubscribed: true })), owner, AFTER), 'unsubscribed');
    assert.equal(await runCheckIn(store, deps(send, null), owner, AFTER), 'skipped');
    assert.equal(await runCheckIn(store, deps(send, profile({ morningAt: '8am' })), owner, AFTER), 'skipped');
    const paused = await setup({ paused: true });
    await waitingItem(paused.store, 'Marco Diaz', { kind: 'lead' });
    assert.equal(await runCheckIn(paused.store, deps(send), paused.owner, AFTER), 'skipped');
    assert.equal(sent.length, 0);
  });

  test('a failed send gives the day back so the next tick tries again', async () => {
    const { store, owner } = await setup();
    await waitingItem(store, 'Marco Diaz', { kind: 'lead' });
    await assert.rejects(runCheckIn(store, deps(fakeSender({ fail: true }).send), owner, AFTER), /mail service down/);
    const { sent, send } = fakeSender();
    assert.equal(await runCheckIn(store, deps(send), owner, AFTER + 15 * 60_000), 'sent');
    assert.equal(sent.length, 1);
  });

  test('Spanish owners get it in Spanish; an expired sign-in is listed; long lists are cut short', async () => {
    const { store, owner } = await setup({ language: 'es' });
    const live: Owner = { ...owner, live: ['test-inbox', 'gmail'] };
    await store.saveConnection({ ownerId: OWNER, account: 'gmail', status: 'expired', tokenCipher: null, scopes: [] });
    for (let i = 0; i < MAX_LISTED + 2; i++) await waitingItem(store, `Cliente ${i}`, { kind: 'lead' });
    const { sent, send } = fakeSender();
    assert.equal(await runCheckIn(store, deps(send), live, AFTER), 'sent');
    const [{ subject, text }] = sent;
    assert.equal(subject, `${MAX_LISTED + 3} cosas te esperan esta mañana`);
    assert.match(text, /Buenos días, Dana\./);
    assert.match(text, /Y 3 más en tu escritorio\./);
    assert.match(text, /portal\?lang=es/);
  });

  test('names from strangers are escaped in the email', async () => {
    const { store, owner } = await setup();
    await waitingItem(store, '<img src=x onerror=alert(1)>', { kind: 'lead' });
    const { sent, send } = fakeSender();
    await runCheckIn(store, deps(send), owner, AFTER);
    assert.doesNotMatch(sent[0].html, /<img/);
  });

  test('a tick drafts the new lead, then the check-in calls it out', async () => {
    const data = emptyData();
    const store = memoryStore(data);
    await store.saveOwner({ ownerId: OWNER, config: starterConfig(OWNER, 'Harborline Bikes'), live: ['test-inbox'] });
    dropInTestInbox(data, OWNER, { id: 'm1', from: 'marco@example.com', fromName: 'Marco Diaz', subject: 'Tune-up', body: 'Got room Friday?', at: AFTER, kind: 'lead' });
    const drafter: Drafter = { async draft() { return { body: 'Friday works!', usd: 0 }; } };
    const { sent, send } = fakeSender();
    const result = await runTick({ store, channels: { 'test-inbox': testInbox(data) }, drafter, now: AFTER, checkIn: deps(send) });
    assert.equal(result.drafted, 1);
    assert.equal(result.checkIns, 1);
    assert.match(sent[0].text, /Marco Diaz: New lead/);
    assert.deepEqual(result.errors, []);
  });
});
