import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Customer } from '../portal/types.ts';
import type { MailHeader } from './gmail.ts';
import { REGULAR_DAYS, SWEEP_MAX_PEOPLE, groupPeople, keepPeople, notYetKept, sweepSince, type SweepPerson } from './sweep.ts';

const OWNER = 'shop@harborline.example';
const TZ = 'America/Los_Angeles';
const DAY = 24 * 60 * 60_000;
const T0 = Date.parse('2026-12-15T18:00:00Z');

let n = 0;
const received = (from: string, at: number, thread: string, extra: Partial<MailHeader> = {}): MailHeader => ({
  id: `m${++n}`, threadId: thread, at, sent: false, from: { name: from.split('@')[0], address: from }, replyTo: null,
  to: [{ name: 'Shop', address: OWNER }], subject: 'Hi', automated: false, ...extra,
});
const sent = (to: string[], at: number, thread: string, subject = 'Re: Hi'): MailHeader => ({
  id: `m${++n}`, threadId: thread, at, sent: true, from: { name: 'Shop', address: OWNER }, replyTo: null,
  to: to.map((address) => ({ name: '', address })), subject, automated: false,
});
const group = (mail: MailHeader[]) => groupPeople(mail, { ownerEmail: OWNER, timeZone: TZ });

describe('the Gmail sweep', () => {
  test('someone the owner wrote back to is a past customer', () => {
    const [ana] = group([received('ana@example.com', T0 - 10 * DAY, 't1'), sent(['ana@example.com'], T0 - 10 * DAY + 3600_000, 't1')]);
    assert.equal(ana.kind, 'customer');
    assert.equal(ana.name, 'ana');
    assert.equal(ana.id, 'gmail:ana@example.com');
  });

  test('a stranger the owner never answered is left out', () => {
    assert.deepEqual(group([received('cold@example.com', T0 - 2 * DAY, 't1'), received('cold@example.com', T0 - DAY, 't2'), received('cold@example.com', T0, 't3')]), []);
  });

  test('a quote with no reply after it is open; a reply closes it', () => {
    const open = group([received('leo@example.com', T0 - 5 * DAY, 't1'), sent(['leo@example.com'], T0 - 4 * DAY, 't1', 'Your estimate for the tune-up')]);
    assert.equal(open[0].kind, 'quote');
    assert.deepEqual(open[0].quote, { subject: 'Your estimate for the tune-up', at: T0 - 4 * DAY });
    const hour = 3600_000;
    const answered = group([received('leo@example.com', T0, 't1'), sent(['leo@example.com'], T0 + hour, 't1', 'Quote'), received('leo@example.com', T0 + 2 * hour, 't1')]);
    assert.equal(answered[0].kind, 'customer');
  });

  test('Spanish quote words count too', () => {
    assert.equal(group([sent(['rosa@example.com'], T0, 't1', 'Cotización para su bici')])[0].kind, 'quote');
  });

  test(`mail on ${REGULAR_DAYS} separate days makes a regular; the same day twice counts once`, () => {
    const mail = [received('mia@example.com', T0 - 30 * DAY, 'a'), sent(['mia@example.com'], T0 - 30 * DAY + 600_000, 'a'), received('mia@example.com', T0 - 10 * DAY, 'b')];
    assert.equal(group(mail)[0].kind, 'customer');
    assert.equal(group(mail)[0].days, 2);
    const third = group([...mail, received('mia@example.com', T0, 'c')]);
    assert.equal(third[0].kind, 'regular');
    assert.equal(third[0].days, 3);
  });

  test('newsletters, the owner and group sends are filtered out', () => {
    const found = group([
      received('news@shop.example', T0 - DAY, 'n', { automated: true }), sent(['news@shop.example'], T0, 'n'),
      sent([OWNER], T0, 'self', 'Quote notes'),
      sent(['a@example.com', 'b@example.com', 'c@example.com', 'd@example.com', 'e@example.com', 'f@example.com'], T0, 'blast', 'Holiday quote'),
    ]);
    assert.deepEqual(found, []);
  });

  test('a contact form reply counts for the customer in Reply-To', () => {
    const form = received('noreply@harborline.example', T0 - DAY, 't1', { replyTo: { name: 'Leo Park', address: 'leo@example.com' } });
    const [leo] = group([form, sent(['leo@example.com'], T0, 't1')]);
    assert.equal(leo.email, 'leo@example.com');
    assert.equal(leo.name, 'Leo Park');
  });

  test('open quotes come first, then regulars, then customers, newest first; the deck is capped', () => {
    const mail = [
      received('old@example.com', T0 - 20 * DAY, 'o'), sent(['old@example.com'], T0 - 19 * DAY, 'o'),
      received('new@example.com', T0 - 2 * DAY, 'w'), sent(['new@example.com'], T0 - DAY, 'w'),
      sent(['q@example.com'], T0 - 30 * DAY, 'q', 'Estimate'),
    ];
    assert.deepEqual(group(mail).map((p) => p.email), ['q@example.com', 'new@example.com', 'old@example.com']);
    const many = Array.from({ length: SWEEP_MAX_PEOPLE + 5 }, (_, i) => sent([`p${i}@example.com`], T0 - i * 1000, `t${i}`, 'Quote'));
    assert.equal(group(many).length, SWEEP_MAX_PEOPLE);
  });

  test('the window is 90 days back from the time passed in', () => {
    assert.equal(sweepSince(T0), T0 - 90 * DAY);
  });
});

describe('keeping what the owner swiped', () => {
  const ana: SweepPerson = { id: 'gmail:ana@example.com', name: 'Ana Rider', email: 'ana@example.com', kind: 'quote', firstAt: T0 - DAY, lastAt: T0, days: 2, quote: { subject: 'Estimate', at: T0 } };
  const leo: SweepPerson = { id: 'gmail:leo@example.com', name: 'Leo Park', email: 'leo@example.com', kind: 'customer', firstAt: T0, lastAt: T0, days: 1 };
  const onDesk: Customer = { id: 'c1', name: 'Ana R.', email: 'Ana@example.com', sources: ['square'], note: 'Gate code 12', kept: true };

  test('a new person is added kept, with what the mail showed', () => {
    const [added] = keepPeople([], [leo]);
    assert.deepEqual(added, { id: leo.id, name: 'Leo Park', email: 'leo@example.com', sources: ['gmail'], kept: true, mailSeen: { kind: 'customer', days: 1, lastAt: new Date(T0).toISOString() } });
  });

  test('someone already on the desk gets Gmail added, not a twin, and keeps their note', () => {
    const out = keepPeople([onDesk], [ana]);
    assert.equal(out.length, 1);
    assert.deepEqual(out[0].sources, ['square', 'gmail']);
    assert.equal(out[0].note, 'Gate code 12');
    assert.equal(out[0].mailSeen?.quoteSubject, 'Estimate');
  });

  test('people already kept get no card; skipped people were never stored', () => {
    assert.deepEqual(notYetKept([onDesk], [ana, leo]), [leo]);
    assert.deepEqual(notYetKept([{ ...onDesk, kept: false }], [ana]), [ana]);
  });
});
