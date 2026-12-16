import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { runCheckIn, type CheckInDeps, type CheckInMail } from './checkIn.ts';
import { starterConfig } from './config.ts';
import { memoryStore } from './memoryStore.ts';
import { itemIdFor, runTick } from './tick.ts';
import type { Channel, Drafter, Inbound, JackItem, JackStore } from './types.ts';

const OWNER = 'owner-harborline';
const T0 = Date.parse('2026-12-15T10:00:00-08:00');
const MIN = 60_000;

const MESSAGE: Inbound = { id: 'm-1', channel: 'test-inbox', from: 'ana@example.com', fromName: 'Ana', subject: 'Flat tire', body: 'Fix it?', at: T0, kind: 'lead' };

// A channel that keeps offering the same message until the tick marks it seen, like Gmail does.
const stickyChannel = (): Channel => ({
  id: 'test-inbox',
  async fetchNew(_owner, isSeen) { return (await isSeen(MESSAGE.id)) ? [] : [MESSAGE]; },
  async send() {},
});

async function setup() {
  const store = memoryStore();
  await store.saveOwner({ ownerId: OWNER, config: starterConfig(OWNER, 'Harborline Bikes'), live: ['test-inbox'] });
  return store;
}

describe('tick: overlapping runs', () => {
  test('a slow overlapping tick writes a sent reply back to waiting, so it can be approved and sent again', async () => {
    const store = await setup();
    const id = itemIdFor(OWNER, MESSAGE);
    // While this tick waits on the model, another tick drafted it, the owner approved, and it went out.
    const slowDrafter: Drafter = {
      async draft() {
        const sent: JackItem = {
          id, ownerId: OWNER, channel: 'test-inbox', status: 'sent', to: MESSAGE.from, toName: 'Ana', subject: 'Re: Flat tire',
          body: 'Sent already', why: '', replyTo: MESSAGE.id, createdAt: T0, updatedAt: T0, sendAt: T0, approvedBy: { by: 'owner' }, sentAt: T0, note: null,
        };
        await store.saveItem(sent);
        await store.markSeen(OWNER, 'test-inbox', MESSAGE.id);
        return { body: 'Second draft', usd: 0.002 };
      },
    };
    await runTick({ store, channels: { 'test-inbox': stickyChannel() }, drafter: slowDrafter, now: T0 });
    const [after] = await store.items(OWNER);
    assert.equal(after.status, 'sent', `item went back to ${after.status} with body "${after.body}"`);
  });
});

describe('tick: a save fails after the mail is out', () => {
  const queued = (ownerId: string, id: string): JackItem => ({
    id, ownerId, channel: 'test-inbox', status: 'queued', to: 'ana@example.com', toName: 'Ana', subject: 'Re: hi', body: 'Hi',
    why: '', replyTo: null, createdAt: T0 - 10 * MIN, updatedAt: T0 - 10 * MIN, sendAt: T0 - MIN, approvedBy: { by: 'owner' }, sentAt: null, note: null,
  });

  test('other owners still send, and the unsure one is never resent but flagged to the owner after a while', async () => {
    const base = memoryStore();
    const store: JackStore = {
      ...base,
      async saveItem(item) {
        if (item.id === 'a1' && item.status === 'sent') throw new Error('database down');
        return base.saveItem(item);
      },
    };
    for (const ownerId of ['owner-a', 'owner-b']) {
      await store.saveOwner({ ownerId, config: starterConfig(ownerId, 'Shop'), live: ['test-inbox'] });
    }
    await base.saveItem(queued('owner-a', 'a1'));
    await base.saveItem(queued('owner-b', 'b1'));
    const sends: string[] = [];
    const channel: Channel = { id: 'test-inbox', async fetchNew() { return []; }, async send(_owner, item) { sends.push(item.id); } };
    const tick = (now: number) => runTick({ store, channels: { 'test-inbox': channel }, drafter: { async draft() { return { body: '', usd: 0 }; } }, now });

    const first = await tick(T0);
    assert.deepEqual(sends.sort(), ['a1', 'b1']);
    assert.equal(first.errors.length, 1);
    assert.equal((await base.items('owner-b'))[0].status, 'sent');
    assert.equal((await base.items('owner-a'))[0].status, 'sending');

    await tick(T0 + 5 * MIN);
    assert.equal((await base.items('owner-a'))[0].status, 'sending', 'too soon to call it');

    await tick(T0 + 30 * MIN);
    const [unsure] = await base.items('owner-a');
    assert.equal(unsure.status, 'blocked');
    assert.match(unsure.note ?? '', /Sent folder/);
    assert.deepEqual(sends.sort(), ['a1', 'b1'], 'nothing went out twice');
  });
});

// ---- Morning check-in around midnight and DST ----

const LA = 'America/Los_Angeles';

async function checkInSetup(morningAt: string) {
  const store: JackStore = memoryStore();
  await store.saveOwner({ ownerId: OWNER, config: { ...starterConfig(OWNER, 'Harborline Bikes'), quietHours: { ...starterConfig(OWNER, 'x').quietHours, timeZone: LA } }, live: ['test-inbox'] });
  await store.saveItem({
    id: 'w1', ownerId: OWNER, channel: 'test-inbox', status: 'waiting', to: 'ana@example.com', toName: 'Ana', subject: 'Re: hi', body: 'Hi',
    why: '', replyTo: 'm', createdAt: T0, updatedAt: T0, sendAt: null, approvedBy: null, sentAt: null, note: null, kind: 'lead',
  });
  const sent: { mail: CheckInMail; at: number }[] = [];
  let at = 0;
  const deps: CheckInDeps = {
    async profile() { return { email: 'owner@example.com', firstName: 'Kai', morningAt, unsubscribed: false }; },
    async send(mail) { sent.push({ mail, at }); },
  };
  const owner = (await store.owner(OWNER))!;
  const run = async (now: number) => { at = now; return runCheckIn(store, deps, owner, now); };
  return { sent, run };
}

const localDay = (at: number) => new Intl.DateTimeFormat('en-CA', { timeZone: LA, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
const localTime = (at: number) => new Intl.DateTimeFormat('en-US', { timeZone: LA, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at);

async function everyFifteen(morningAt: string, fromIso: string, hours: number) {
  const { sent, run } = await checkInSetup(morningAt);
  const start = Date.parse(fromIso);
  const due = new Set<string>();
  for (let t = start; t < start + hours * 60 * MIN; t += 15 * MIN) {
    if (localTime(t) >= morningAt) due.add(localDay(t));
    await run(t);
  }
  return { sent, due: [...due] };
}

describe('check-in: clocks and calendars', () => {
  for (const [label, from] of [['spring forward (Mar 8 2026)', '2026-03-07T00:00:00-08:00'], ['fall back (Nov 1 2026)', '2026-10-31T00:00:00-07:00']] as const) {
    for (const morningAt of ['00:00', '01:30', '02:30', '07:00', '23:45']) {
      test(`${label}, morning at ${morningAt}: exactly one email per local day, never before the chosen time`, async () => {
        const { sent, due } = await everyFifteen(morningAt, from, 72);
        const days = sent.map((s) => localDay(s.at));
        assert.deepEqual(days, due, `sent on ${days.join(', ')}`);
        assert.ok(days.length >= 2);
        for (const s of sent) assert.ok(localTime(s.at) >= morningAt, `sent at ${localTime(s.at)} before ${morningAt}`);
        for (const s of sent) assert.equal(s.mail.idempotencyKey, `jack-checkin-${OWNER}-${localDay(s.at)}`);
      });
    }
  }

  test('23:59 and 00:01 are different days: one each, and five overlapping ticks at once still send one', async () => {
    const { sent, run } = await checkInSetup('00:00');
    const before = Date.parse('2026-12-15T23:59:00-08:00');
    await Promise.all(Array.from({ length: 5 }, () => run(before)));
    await Promise.all(Array.from({ length: 5 }, () => run(before + 2 * MIN)));
    assert.deepEqual(sent.map((s) => localDay(s.at)), ['2026-12-15', '2026-12-16']);
  });

  test('a tick runs every owner even if one has a broken time zone', async () => {
    const store = memoryStore();
    const base = starterConfig('bad', 'Bad Zone');
    await store.saveOwner({ ownerId: 'bad', config: { ...base, quietHours: { ...base.quietHours, timeZone: 'Not/AZone' } }, live: ['test-inbox'] });
    await store.saveOwner({ ownerId: OWNER, config: starterConfig(OWNER, 'Good'), live: ['test-inbox'] });
    await store.saveItem({
      id: 'w2', ownerId: OWNER, channel: 'test-inbox', status: 'waiting', to: 'a@example.com', toName: 'A', subject: '', body: 'x',
      why: '', replyTo: null, createdAt: T0, updatedAt: T0, sendAt: null, approvedBy: null, sentAt: null, note: null,
    });
    const sent: string[] = [];
    const result = await runTick({
      store, channels: {}, drafter: { async draft() { return { body: '', usd: 0 }; } }, now: T0,
      checkIn: { async profile() { return { email: 'o@example.com', firstName: '', morningAt: '06:00', unsubscribed: false }; }, async send(m) { sent.push(m.ownerId); } },
    });
    assert.deepEqual(sent, [OWNER]);
    assert.equal(result.errors.length, 1);
  });
});
