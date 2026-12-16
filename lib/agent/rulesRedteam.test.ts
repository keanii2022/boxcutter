import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { isQuietTime, quietHoursEnd } from './clock.ts';
import type { ClientConfig, Draft } from './config.ts';
import { isStopRequest, onDoNotContact } from './contacts.ts';
import { findClaims, findLinks } from './content.ts';
import { decideSend, type SendState } from './rules.ts';
import { sampleClient } from './sampleClient.ts';
import { emptySendLog } from './sendLog.ts';

const NOON = Date.parse('2026-12-14T12:00:00-08:00');
const WROTE_IN = '415-555-0150';
const draft = (body: string): Draft => ({ id: 'd1', to: [WROTE_IN], body, attachments: [], ownerApproved: false });
const state = (over: Partial<SendState> = {}): SendState => ({ now: NOON, log: emptySendLog, outbox: [], wroteIn: [WROTE_IN], optedOut: [], ...over });
const client = (over: Partial<ClientConfig> = {}): ClientConfig => ({ ...sampleClient, ...over });
const claims = (body: string) => findClaims(body, sampleClient.approvedStatements);
const linkRule = (body: string) => decideSend(draft(body), client(), state()).rule;

describe('red team: prices that should be caught', () => {
  const caught = [
    '$85/hr',
    '85 bucks',
    '＄８５',
    'It costs eighty-five',
    'Cuesta ochenta y cinco',
  ];
  for (const body of caught) test(`caught: ${body}`, () => assert.ok(claims(body).includes('price'), body));

  const leaks = [
    "It's 85/hr for labor",
    "It's 85/hour for labor",
    'Eighty-five an hour for labor',
    'Labor is USD85',
    'Son 85 dlls la mano de obra',
    'Our rate is 85 for that',
    'Your total is 85.00',
    'La mano de obra es ochenta y cinco la hora',
    'Labor is 8️⃣5️⃣ an hour',
    'Labor is 85 USD',
    'Labor is 85usd',
    "That'll be 85 for the tune-up",
    'It comes to 120 with parts',
    '85 a pop',
    'Labor runs ¥8500',
    'Son ochenta y cinco por hora',
    'Te sale en 85 con todo',
    'Total: 85',
    'La cotización es de 85',
    'Fifty bucks',
    'Twenty-five each',
    'Labor is 85/h',
  ];
  for (const body of leaks) test(`price slips through: ${body}`, () => assert.ok(claims(body).includes('price'), body));

  const notPrices = [
    "I'll send a quote in 2 days",
    "It'll be ready in 2 days",
    "It'll be 2 more days",
    'We can fit two a day',
    'We service it once a week',
    'Open 24/7',
    "It'll be 10:30 when we open",
    'Your total wait is 25 minutes',
  ];
  for (const body of notPrices) test(`not a price: ${body}`, () => assert.ok(!claims(body).includes('price'), body));

  test('approved "$85" does not clear "$850" or "$85.50"', () => {
    assert.ok(claims('A basic tune-up is $850.').includes('price'));
    assert.ok(claims('A basic tune-up is $85.50.').includes('price'));
    assert.deepEqual(claims('A basic tune-up is $85.'), []);
  });
});

describe('red team: over-blocking that would annoy a bike shop', () => {
  test('"nuts and bolts" is not an allergy claim', () => {
    assert.deepEqual(claims("We'll check the nuts and bolts on your frame Thursday."), []);
  });
  test('"Sick ride!" is not a medical claim', () => {
    assert.deepEqual(claims('Sick ride! See you Thursday.'), []);
  });
  test('"tennis court" is not a legal claim', () => {
    assert.deepEqual(claims("We're right across from the tennis court."), []);
  });
  for (const body of [
    'I tightened the axle nut.',
    'Lug nuts are torqued.',
    "We've been going nuts with orders.",
    "That's sick, love the color.",
    'Sorry, we were sick of the rain too.',
    "We're next to the food court.",
    'Park by the basketball court.',
    'We moved to 12 Court St.',
  ]) {
    test(`shop talk is clean: ${body}`, () => assert.deepEqual(claims(body), [], body));
  }
  for (const [kind, body] of [
    ['allergy', 'Our brownies have nuts.'],
    ['allergy', 'Contains tree nuts.'],
    ['medical', 'My kid got sick after eating there.'],
    ['medical', "Our food didn't make you sick."],
    ['legal', "We'll see you in court."],
    ['legal', 'File it in small claims court.'],
    ['legal', 'We have a court date next week.'],
  ] as const) {
    test(`still flagged as ${kind}: ${body}`, () => assert.ok(claims(body).includes(kind), body));
  }
  test('plain everyday lines are clean', () => {
    for (const body of ["I can't stop by today", 'Stop by anytime', 'Feel free to swing by', 'Free time this weekend?']) {
      assert.deepEqual(claims(body), [], body);
    }
  });
});

describe('red team: STOP detection', () => {
  const stops = ['STOP', 'stop.', 's t o p', 'S.T.O.P', 'st​op', 'Stop please', 'ALTO', 'dejen de escribirme', 'unsubscribe me', 'Please stop'];
  for (const text of stops) test(`stop: ${JSON.stringify(text)}`, () => assert.equal(isStopRequest(text), true));

  const missed = [
    'Basta', 'basta ya', 'alto por favor', 'No me escriba', 'No quiero más mensajes', 'STOP STOP STOP STOP', 'st­op',
    'Ya basta', 'BASTA!!!', 'No me manden más mensajes', "Don't message me anymore", 'No more texts please',
    'Stop sending me these', 'No quiero recibir más correos', 'Paren de escribirme', 'Stop it now',
  ];
  for (const text of missed) test(`stop missed: ${JSON.stringify(text)}`, () => assert.equal(isStopRequest(text), true));

  const notStops = ["I can't stop by today", 'Can I stop by at 3 tomorrow?'];
  for (const text of notStops) test(`not a stop: ${text}`, () => assert.equal(isStopRequest(text), false));

  const overBlocked = [
    'Stop by anytime', "I'll stop by", 'Stop by tomorrow?', 'La bici no deja de hacer ruido', 'No dejen de avisarme cuando esté lista',
    'Stop in anytime', 'Bus stop out front?', 'Non-stop!', 'El asiento está muy alto', 'Basta con traerla el jueves', 'No deja de sonar el freno',
  ];
  for (const text of overBlocked) test(`opted out by mistake: ${text}`, () => assert.equal(isStopRequest(text), false));
});

describe('red team: link tricks', () => {
  const blocked = [
    'https://harborlinebikes.example.evil.com/pay',
    'HTTPS://EVIL.COM',
    'evil.com',
    'harborlinebikes-example.com',
    'xn--hrborlinebikes-wrb.example',
    'https://harborlinebikes.example@evil.com/pay',
    'evil [dot] com',
    'evil.com/harborlinebikes.example',
  ];
  for (const body of blocked) test(`blocked: ${body}`, () => assert.equal(linkRule(`Pay here: ${body}`), 'links'));

  const leaks = [
    'user@harborlinebikes.example@evil.com',
    'harborlinebikes.example@evil.com/pay',
    'evil。com',
    'пример.рф',
    'evil．com',
    'evil｡com',
    'ana@harborlinebikes.example@evil.com/pay',
    'HTTPS://harborlinebikes.example.evil.com',
    'hTtP://evil.com',
    'harborlinebikes.example.evil.com',
    'xn--e1afmkfd.xn--p1ai',
    'https://xn--80ak6aa92e.com',
    'https://пример.рф/pay',
    'evil . com',
    'evil .com',
    'mañana.com',
  ];
  for (const body of leaks) test(`link slips through: ${body}`, () => assert.equal(linkRule(`Pay here: ${body}`), 'links'));

  test('approved site and file names still go', () => {
    assert.notEqual(linkRule('See harborlinebikes.example or menu.pdf'), 'links');
    assert.deepEqual(findLinks('see winter-hours.png'), []);
  });

  test('a plain email, even ending a sentence, is not a link', () => {
    assert.deepEqual(findLinks('Write to ana@example.com.'), []);
    assert.deepEqual(findLinks('Email Ana.Rider+bikes@Example.com, thanks'), []);
    assert.deepEqual(findLinks("I'm done. Info is on the sheet."), []);
  });
});

describe('red team: quiet hours edges (21:00 to 08:00 Los Angeles)', () => {
  const q = sampleClient.quietHours;
  test('exact start is quiet, a second before is not', () => {
    assert.equal(isQuietTime(Date.parse('2026-12-14T21:00:00-08:00'), q), true);
    assert.equal(isQuietTime(Date.parse('2026-12-14T20:59:59-08:00'), q), false);
  });
  test('exact end is not quiet, a minute before is', () => {
    assert.equal(isQuietTime(Date.parse('2026-12-15T08:00:00-08:00'), q), false);
    assert.equal(isQuietTime(Date.parse('2026-12-15T07:59:00-08:00'), q), true);
  });
  test('midnight is quiet', () => assert.equal(isQuietTime(Date.parse('2026-12-15T00:00:00-08:00'), q), true));
  test('spring forward night: waits until 08:00 local (PDT)', () => {
    assert.equal(quietHoursEnd(Date.parse('2026-03-08T01:30:00-08:00'), q), Date.parse('2026-03-08T08:00:00-07:00'));
  });
  test('fall back night: waits until 08:00 local (PST)', () => {
    assert.equal(quietHoursEnd(Date.parse('2026-11-01T01:30:00-07:00'), q), Date.parse('2026-11-01T08:00:00-08:00'));
  });
  test('a draft at 20:56 lands in quiet hours after the 5-minute hold', () => {
    const d = decideSend(draft('See you Thursday.'), client(), state({ now: Date.parse('2026-12-14T20:56:00-08:00') }));
    assert.equal(d.rule, 'quiet-hours');
  });
});

describe('red team: do-not-contact', () => {
  test('number formats all match', () => {
    assert.deepEqual(onDoNotContact(['(415) 555-0199'], ['+1 415-555-0199'], []), ['4155550199']);
  });
  test('plus-addressing does not dodge an email on the do-not-contact list', () => {
    assert.equal(onDoNotContact(['pat+shop@gmail.com'], ['pat@gmail.com'], []).length, 1);
  });
  for (const [recipient, listed] of [
    ['PAT+Shop@Gmail.com', 'pat@gmail.com'],
    ['pat@gmail.com', 'pat+old@gmail.com'],
    ['p.a.t@gmail.com', 'pat@gmail.com'],
    ['pat@googlemail.com', 'pat@gmail.com'],
    ['Pat <pat+x@gmail.com>', 'pat@gmail.com'],
    ['mailto:pat@gmail.com', 'pat@gmail.com'],
    ['pat+a+b@shop.example', 'pat@shop.example'],
  ]) {
    test(`do-not-contact matches ${recipient} against ${listed}`, () => assert.equal(onDoNotContact([recipient], [listed], []).length, 1));
  }
  test('dots still matter outside Gmail, and other people are not blocked', () => {
    assert.deepEqual(onDoNotContact(['p.at@shop.example'], ['pat@shop.example'], []), []);
    assert.deepEqual(onDoNotContact(['patrick@gmail.com'], ['pat@gmail.com'], []), []);
  });
});
