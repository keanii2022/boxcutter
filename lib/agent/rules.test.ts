import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { ClientConfig, Draft } from './config.ts';
import { isStopRequest } from './contacts.ts';
import { findClaims, findLinks } from './content.ts';
import { cancel, enqueue, OUTBOX_HOLD_MS, pauseJack, releaseDue, type Outbox } from './outbox.ts';
import { decideSend, type SendState } from './rules.ts';
import { sampleClient } from './sampleClient.ts';
import { appendSend, emptySendLog, type SendLog } from './sendLog.ts';

const MINUTE = 60_000;
const NOON = Date.parse('2026-12-14T12:00:00-08:00');
const NIGHT = Date.parse('2026-12-14T23:30:00-08:00');
const KNOWN = '415-555-0134';
const WROTE_IN = '415-555-0150';
const STRANGER = '415-555-0160';

function draft(over: Partial<Draft> = {}): Draft {
  return { id: 'd1', to: [WROTE_IN], body: 'Thanks for reaching out! We can take a look Thursday.', attachments: [], ownerApproved: false, ...over };
}

function client(over: Partial<ClientConfig> = {}): ClientConfig {
  return { ...sampleClient, ...over };
}

function state(over: Partial<SendState> = {}): SendState {
  return { now: NOON, log: emptySendLog, outbox: [], wroteIn: [WROTE_IN], optedOut: [], ...over };
}

function manyPeople(count: number): string[] {
  return Array.from({ length: count }, (_, index) => `415-555-${String(1000 + index)}`);
}

describe('trust levels', () => {
  test('Level 2 sends a reply on its own after the 5-minute hold', () => {
    const decision = decideSend(draft(), client(), state());
    assert.equal(decision.outcome, 'send-after-hold');
    assert.equal(decision.rule, 'outbox-hold');
    if (decision.outcome === 'send-after-hold') {
      assert.equal(decision.sendAt, NOON + OUTBOX_HOLD_MS);
      assert.deepEqual(decision.approvedBy, { by: 'trust-level', level: 2 });
    }
  });

  test('Level 1 drafts everything, even a reply', () => {
    const decision = decideSend(draft(), client({ trustLevel: 1 }), state());
    assert.equal(decision.outcome, 'needs-owner-ok');
    assert.equal(decision.rule, 'trust-level');
  });

  test('Level 2 still asks before messaging a contact who did not write in', () => {
    const decision = decideSend(draft({ to: [KNOWN] }), client(), state());
    assert.equal(decision.outcome, 'needs-owner-ok');
    assert.equal(decision.rule, 'trust-level');
  });

  test('a reply to two people only counts when both wrote in', () => {
    const decision = decideSend(draft({ to: [WROTE_IN, KNOWN] }), client(), state());
    assert.equal(decision.outcome, 'needs-owner-ok');
  });

  test('the owner tapping OK sends at Level 1 and is logged as the owner', () => {
    const decision = decideSend(draft({ ownerApproved: true }), client({ trustLevel: 1 }), state());
    assert.equal(decision.outcome, 'send-after-hold');
    if (decision.outcome === 'send-after-hold') assert.deepEqual(decision.approvedBy, { by: 'owner' });
  });
});

describe('cold outreach', () => {
  test('a stranger always needs an OK', () => {
    const decision = decideSend(draft({ to: [STRANGER] }), client(), state());
    assert.equal(decision.outcome, 'needs-owner-ok');
    assert.equal(decision.rule, 'cold-outreach');
  });

  test('one stranger hidden among contacts still needs an OK', () => {
    const decision = decideSend(draft({ to: [WROTE_IN, STRANGER] }), client(), state());
    assert.equal(decision.rule, 'cold-outreach');
  });

  test('the same number written another way is still a contact', () => {
    const decision = decideSend(draft({ to: ['+1 (415) 555.0150'] }), client(), state());
    assert.equal(decision.outcome, 'send-after-hold');
  });

  test('the signed switch lets Level 2 reach a stranger on its own', () => {
    const signed = client({ coldOutreachOkInWriting: { signedBy: 'Rosa Vale', signedOn: '2026-12-01' } });
    assert.equal(decideSend(draft({ to: [STRANGER] }), signed, state()).outcome, 'send-after-hold');
  });

  test('the signed switch does nothing at Level 1', () => {
    const signed = client({ trustLevel: 1, coldOutreachOkInWriting: { signedBy: 'Rosa Vale', signedOn: '2026-12-01' } });
    assert.equal(decideSend(draft({ to: [STRANGER] }), signed, state()).outcome, 'needs-owner-ok');
  });
});

describe('prices, discounts, refunds, promises, legal and medical claims', () => {
  const asks = (body: string) => decideSend(draft({ body }), client(), state());

  test("the owner's own wording goes through", () => {
    assert.equal(asks('Sure! A basic tune-up is $85.').outcome, 'send-after-hold');
    assert.equal(asks('Yes, every repair comes with a 30-day guarantee on our labor').outcome, 'send-after-hold');
  });

  for (const body of [
    'A basic tune-up is $850.',
    'A basic tune-up is $85.50 today.',
    'A basic tune-up is $95.',
    'It runs about ninety dollars.',
    'That costs around eighty five.',
    'We do it for 85 an hour.',
    'Tubes are 12 each.',
    'Call it 2 grand.',
    'Son 85 por hora.',
  ]) {
    test(`price in other words goes to the owner: ${body}`, () => {
      const decision = asks(body);
      assert.equal(decision.outcome, 'needs-owner-ok');
      assert.equal(decision.rule, 'claims');
    });
  }

  for (const [kind, body] of [
    ['discount', 'I can knock 10% off for you.'],
    ['discount', 'The first one is on the house.'],
    ['discount', 'La primera visita es gratis.'],
    ['refund', 'We will give you your money back.'],
    ['promise', 'I promise it will be ready Friday.'],
    ['promise', 'Ready by Friday, guaranteed.'],
    ['legal', 'We are fully licensed and insured.'],
    ['medical', 'This saddle cures back pain.'],
  ] as const) {
    test(`${kind} outside the rules goes to the owner: ${body}`, () => {
      assert.deepEqual(findClaims(body, sampleClient.approvedStatements), [kind]);
      assert.equal(asks(body).rule, 'claims');
    });
  }

  test('zero-width characters cannot hide a claim', () => {
    assert.equal(asks('We can re​fund you.').rule, 'claims');
  });

  test('plain talk is not a claim', () => {
    assert.deepEqual(findClaims('Feel free to stop by, we have free time at 3.', []), []);
  });

  test('the owner can approve a message with a new price', () => {
    assert.equal(decideSend(draft({ body: 'I can do $70 this once.', ownerApproved: true }), client(), state()).outcome, 'send-after-hold');
  });
});

describe('caps and batches', () => {
  test('a batch of 10 is fine, 11 needs an OK', () => {
    const everyone = manyPeople(11);
    const ten = decideSend(draft({ to: everyone.slice(0, 10) }), client(), state({ wroteIn: everyone }));
    const eleven = decideSend(draft({ to: everyone }), client(), state({ wroteIn: everyone }));
    assert.equal(ten.outcome, 'send-after-hold');
    assert.equal(eleven.outcome, 'needs-owner-ok');
    assert.equal(eleven.rule, 'batch');
  });

  test('the same person listed 11 ways is one person, not a batch', () => {
    const decision = decideSend(draft({ to: Array(11).fill(WROTE_IN) }), client(), state());
    assert.equal(decision.outcome, 'send-after-hold');
  });

  test('the hourly cap blocks even an owner-approved message', () => {
    let log: SendLog = emptySendLog;
    for (let index = 0; index < 20; index += 1) log = appendSend(log, { messageId: `m${index}`, to: [WROTE_IN], sentAt: NOON - 10 * MINUTE, approvedBy: { by: 'owner' } });
    const decision = decideSend(draft({ ownerApproved: true }), client(), state({ log }));
    assert.equal(decision.outcome, 'blocked');
    assert.equal(decision.rule, 'caps');
  });

  test('sends older than an hour no longer count toward the hourly cap', () => {
    let log: SendLog = emptySendLog;
    for (let index = 0; index < 20; index += 1) log = appendSend(log, { messageId: `m${index}`, to: [WROTE_IN], sentAt: NOON - 61 * MINUTE, approvedBy: { by: 'owner' } });
    assert.equal(decideSend(draft(), client(), state({ log })).outcome, 'send-after-hold');
  });

  test('messages still waiting in the outbox count toward the cap', () => {
    let outbox: Outbox = [];
    const tight = client({ caps: { perHour: 2, perDay: 100 } });
    for (const id of ['a', 'b']) {
      const queued = draft({ id });
      outbox = enqueue(outbox, queued, decideSend(queued, tight, state({ outbox })), NOON);
    }
    assert.equal(decideSend(draft({ id: 'c' }), tight, state({ outbox })).rule, 'caps');
  });

  test('the daily cap blocks', () => {
    let log: SendLog = emptySendLog;
    for (let index = 0; index < 5; index += 1) log = appendSend(log, { messageId: `m${index}`, to: [WROTE_IN], sentAt: NOON - 5 * 60 * MINUTE, approvedBy: { by: 'owner' } });
    const decision = decideSend(draft(), client({ caps: { perHour: 20, perDay: 5 } }), state({ log }));
    assert.equal(decision.rule, 'caps');
  });
});

describe('quiet hours', () => {
  test('a Level 2 reply at night waits until morning', () => {
    const decision = decideSend(draft(), client(), state({ now: NIGHT }));
    assert.equal(decision.outcome, 'send-after-hold');
    assert.equal(decision.rule, 'quiet-hours');
    if (decision.outcome === 'send-after-hold') assert.equal(decision.sendAt, Date.parse('2026-12-15T08:00:00-08:00'));
  });

  test('after midnight is still night', () => {
    const decision = decideSend(draft(), client(), state({ now: Date.parse('2026-12-15T02:00:00-08:00') }));
    assert.equal(decision.rule, 'quiet-hours');
  });

  test('a hold that would end inside quiet hours waits too', () => {
    const decision = decideSend(draft(), client(), state({ now: Date.parse('2026-12-14T20:57:00-08:00') }));
    assert.equal(decision.rule, 'quiet-hours');
  });

  test('8:00 on the dot is daytime', () => {
    const decision = decideSend(draft(), client(), state({ now: Date.parse('2026-12-15T07:55:00-08:00') }));
    assert.equal(decision.rule, 'outbox-hold');
  });

  test('a reply the owner approved goes out at night', () => {
    const decision = decideSend(draft({ ownerApproved: true }), client(), state({ now: NIGHT }));
    assert.equal(decision.rule, 'outbox-hold');
  });

  test('owner-approved outreach that is not a reply still waits for morning', () => {
    const decision = decideSend(draft({ to: [KNOWN], ownerApproved: true }), client(), state({ now: NIGHT }));
    assert.equal(decision.rule, 'quiet-hours');
  });
});

describe('links and attachments', () => {
  const sends = (over: Partial<Draft>) => decideSend(draft({ ownerApproved: true, ...over }), client(), state());

  test('approved links and files go through', () => {
    assert.equal(sends({ body: 'Book here: https://www.harborlinebikes.example/book', attachments: ['Tune-Up-Checklist.pdf'] }).outcome, 'send-after-hold');
  });

  for (const body of [
    'See https://bit.ly/3xYz',
    'See bit.ly/3xYz',
    'See tinyurl[.]com/abc',
    'Go to sketchy-site.example.net',
    'Go to evil dot com',
    'https://harborlinebikes.example.evil.net/book',
  ]) {
    test(`blocked even with the owner's OK: ${body}`, () => {
      const decision = sends({ body });
      assert.equal(decision.outcome, 'blocked');
      assert.equal(decision.rule, 'links');
    });
  }

  test('a file name or an email address is not a link', () => {
    assert.deepEqual(findLinks('See menu.pdf or write to ana.rider@example.com'), []);
  });

  test('a file off the approved list is blocked', () => {
    const decision = sends({ attachments: ['invoice.exe'] });
    assert.equal(decision.outcome, 'blocked');
    assert.equal(decision.rule, 'attachments');
  });
});

describe('do-not-contact', () => {
  test("the owner's list blocks even with an OK", () => {
    const decision = decideSend(draft({ to: ['(415) 555-0199'], ownerApproved: true }), client(), state());
    assert.equal(decision.outcome, 'blocked');
    assert.equal(decision.rule, 'do-not-contact');
  });

  test('someone who texted STOP is blocked', () => {
    const decision = decideSend(draft(), client(), state({ optedOut: [`1${WROTE_IN.replaceAll('-', '')}`] }));
    assert.equal(decision.rule, 'do-not-contact');
  });

  test('STOP is read in any case and wording', () => {
    for (const text of ['STOP', 'StOp', ' stop. ', 'Stop please', 'please stop', 'S T O P', 'Unsubscribe', 'stop texting me!!', "Don't text me again", 'ALTO', 'No me escriban más']) {
      assert.equal(isStopRequest(text), true, text);
    }
  });

  test('ordinary messages are not STOP', () => {
    for (const text of ['Can I stop by at 3 today?', 'Is the shop open until the end of the day?', 'Can I cancel my Thursday appointment?']) {
      assert.equal(isStopRequest(text), false, text);
    }
  });
});

describe('recipients', () => {
  test('no one to send to is blocked', () => {
    assert.equal(decideSend(draft({ to: [] }), client(), state()).rule, 'no-recipients');
  });

  test('something that is not a phone or email is blocked, even next to a real one', () => {
    const decision = decideSend(draft({ to: [WROTE_IN, 'everyone'], ownerApproved: true }), client(), state());
    assert.equal(decision.outcome, 'blocked');
    assert.equal(decision.rule, 'bad-recipient');
  });
});

describe('outbox, Pause Jack and the send log', () => {
  function queued(config: ClientConfig = client()): Outbox {
    return enqueue([], draft(), decideSend(draft(), config, state()), NOON);
  }

  test('nothing leaves before the 5 minutes are up', () => {
    const early = releaseDue(queued(), emptySendLog, client(), NOON + OUTBOX_HOLD_MS - 1, []);
    assert.equal(early.sent.length, 0);
    assert.equal(early.log.length, 0);
  });

  test('it goes out when due and the log says who allowed it', () => {
    const due = releaseDue(queued(), emptySendLog, client(), NOON + OUTBOX_HOLD_MS, []);
    assert.equal(due.sent.length, 1);
    assert.deepEqual(due.log[0].approvedBy, { by: 'trust-level', level: 2 });
    assert.equal(due.log[0].messageId, 'd1');
  });

  test('a released message is never sent twice', () => {
    const first = releaseDue(queued(), emptySendLog, client(), NOON + OUTBOX_HOLD_MS, []);
    const second = releaseDue(first.outbox, first.log, client(), NOON + 2 * OUTBOX_HOLD_MS, []);
    assert.equal(second.sent.length, 0);
    assert.equal(second.log.length, 1);
  });

  test('a cancelled message never goes out', () => {
    const outbox = cancel(queued(), 'd1', NOON + MINUTE);
    const later = releaseDue(outbox, emptySendLog, client(), NOON + 60 * MINUTE, []);
    assert.equal(later.sent.length, 0);
    assert.equal(later.outbox[0].status, 'cancelled');
  });

  test('Pause Jack stops everything queued and blocks new drafts', () => {
    const paused = pauseJack(client(), queued(), NOON + MINUTE);
    assert.equal(paused.outbox[0].status, 'stopped-by-pause');
    assert.equal(releaseDue(paused.outbox, emptySendLog, paused.config, NOON + 60 * MINUTE, []).sent.length, 0);
    const decision = decideSend(draft({ id: 'd2', ownerApproved: true }), paused.config, state());
    assert.equal(decision.outcome, 'blocked');
    assert.equal(decision.rule, 'paused');
  });

  test('a pause set outside the outbox still stops a due message', () => {
    const due = releaseDue(queued(), emptySendLog, client({ paused: true }), NOON + OUTBOX_HOLD_MS, []);
    assert.equal(due.sent.length, 0);
    assert.equal(due.outbox[0].status, 'stopped-by-pause');
  });

  test('STOP during the hold stops the send', () => {
    const due = releaseDue(queued(), emptySendLog, client(), NOON + OUTBOX_HOLD_MS, [WROTE_IN]);
    assert.equal(due.sent.length, 0);
    assert.equal(due.outbox[0].status, 'stopped-by-do-not-contact');
  });

  test('a draft that was not cleared cannot be put in the outbox', () => {
    const cold = draft({ to: [STRANGER] });
    assert.throws(() => enqueue([], cold, decideSend(cold, client(), state()), NOON));
  });

  test('the same draft cannot be queued twice', () => {
    assert.throws(() => enqueue(queued(), draft(), decideSend(draft(), client(), state()), NOON));
  });

  test('the send log cannot be edited after the fact', () => {
    const log = appendSend(emptySendLog, { messageId: 'm1', to: [WROTE_IN], sentAt: NOON, approvedBy: { by: 'owner' } });
    assert.throws(() => (log as unknown as unknown[]).push({}));
    assert.throws(() => {
      (log[0] as { messageId: string }).messageId = 'changed';
    });
  });
});

describe('language', () => {
  test('a Spanish client gets reasons in Spanish', () => {
    const decision = decideSend(draft({ to: [STRANGER] }), client({ language: 'es' }), state());
    assert.match(decision.reason, /contactos/);
  });
});
