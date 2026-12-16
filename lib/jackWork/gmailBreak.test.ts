import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { onDoNotContact } from '../agent/contacts.ts';
import { parseAddress, parseAddressList, replyRaw, toInbound, toMailHeader, type GmailMessage } from './gmail.ts';
import { groupPeople } from './sweep.ts';
import type { MailHeader } from './gmail.ts';

const OWNER_EMAIL = 'owner@harborline.com';

const message = (headers: Record<string, string>, labels = ['INBOX']): GmailMessage => ({
  id: 'm1',
  threadId: 't1',
  labelIds: labels,
  internalDate: String(Date.parse('2026-12-15T10:00:00Z')),
  payload: { mimeType: 'text/plain', headers: Object.entries(headers).map(([name, value]) => ({ name, value })), body: { data: Buffer.from('hi').toString('base64url') } },
});

const toHeader = (raw: string) => Buffer.from(raw, 'base64url').toString('utf8').split('\r\n').find((l) => l.startsWith('To:')) ?? '';

describe('From/Reply-To parsing: odd formats', () => {
  test('plain forms still parse', () => {
    assert.deepEqual(parseAddress('Ana Rider <Ana@X.com>'), { name: 'Ana Rider', address: 'ana@x.com' });
    assert.deepEqual(parseAddress('"Park, Leo" <leo@x.com>'), { name: 'Park, Leo', address: 'leo@x.com' });
    assert.deepEqual(parseAddress('ana+bikes@x.com'), { name: '', address: 'ana+bikes@x.com' });
    assert.deepEqual(parseAddress(''), { name: '', address: '' });
  });

  test('old-style "addr (Name)" From keeps the comment inside the address', () => {
    assert.equal(parseAddress('ana@x.com (Ana Rider)').address, 'ana@x.com');
  });

  test('a display name with escaped quotes turns the whole header into the "address"', () => {
    assert.equal(parseAddress('"Ana \\"Ace\\" Rider" <ana@x.com>').address, 'ana@x.com');
  });

  test('a Reply-To with two bare addresses becomes one "address" that mails both and dodges do-not-contact', () => {
    const inbound = toInbound(message({ From: 'Form <noreply@forms.com>', 'Reply-To': 'cust@x.com, boss@victim.com', Subject: 'Quote?' }), OWNER_EMAIL);
    assert.ok(inbound);
    const raw = replyRaw({ fromName: 'Harborline', fromEmail: OWNER_EMAIL, to: inbound.from, toName: inbound.fromName, subject: 'Re: Quote?', body: 'Hi' });
    // tick.ts checks do-not-contact on [item.to]; a stopped second address slips through.
    assert.deepEqual(onDoNotContact([inbound.from], ['boss@victim.com'], []), [], 'sanity: the combined string is not matched');
    assert.equal(inbound.from, 'cust@x.com', `drafts to "${inbound.from}", To header: ${toHeader(raw)}`);
  });

  test('replyRaw puts any "to" string straight between <>, so "a>, <b" sends to two people', () => {
    const raw = replyRaw({ fromName: 'Harborline', fromEmail: OWNER_EMAIL, to: 'dana@example.com>, <other@evil.com', toName: 'Dana', subject: 'Your quote', body: 'Hi' });
    assert.doesNotMatch(toHeader(raw), /other@evil\.com/, toHeader(raw));
  });

  test('a quoted name with "<" in it loses the real sender instead of crashing', () => {
    const inbound = toInbound(message({ From: '"Bob <via site>" <bob@x.com>', Subject: 'Hi' }), OWNER_EMAIL);
    // Documenting current behavior: the lead is dropped (null), not mis-addressed.
    assert.ok(inbound === null || inbound.from === 'bob@x.com');
  });

  test('missing, empty and huge headers do not throw', () => {
    assert.equal(toInbound({ id: 'x', threadId: 't' }, OWNER_EMAIL), null);
    const bare = toMailHeader({ id: 'x', threadId: 't' });
    assert.equal(bare.from.address, '');
    assert.equal(bare.at, 0);
    const huge = Array.from({ length: 5000 }, (_, i) => `"P, ${i}" <p${i}@x.com>`).join(', ');
    const started = Date.now();
    const list = parseAddressList(huge);
    assert.equal(list.length, 5000);
    assert.ok(Date.now() - started < 1000, 'address list parse is not quadratic');
  });
});

const header = (over: Partial<MailHeader>): MailHeader => ({
  id: 'm', threadId: 't', at: Date.parse('2026-12-01T18:00:00Z'), sent: false,
  from: { name: '', address: '' }, replyTo: null, to: [], subject: '', automated: false, ...over,
});

describe('sweep: owner aliases and odd senders', () => {
  test("the owner's own plus-address shows up as a customer", () => {
    const self = { name: 'Me', address: 'owner+quotes@harborline.com' };
    const mail = [
      header({ id: '1', threadId: 'a', sent: false, from: self, at: Date.parse('2026-12-01T18:00:00Z') }),
      header({ id: '2', threadId: 'a', sent: true, from: { name: 'Me', address: OWNER_EMAIL }, to: [self], at: Date.parse('2026-12-01T19:00:00Z') }),
    ];
    const people = groupPeople(mail, { ownerEmail: OWNER_EMAIL, timeZone: 'America/Los_Angeles' });
    assert.deepEqual(people.map((p) => p.email), []);
  });

  test('owner email in mixed case is still the owner', () => {
    const mail = [
      header({ id: '1', threadId: 'a', sent: false, from: { name: 'Me', address: OWNER_EMAIL } }),
      header({ id: '2', threadId: 'a', sent: true, to: [{ name: 'Me', address: OWNER_EMAIL }], at: Date.parse('2026-12-01T19:00:00Z') }),
    ];
    assert.deepEqual(groupPeople(mail, { ownerEmail: 'Owner@Harborline.com', timeZone: 'America/Los_Angeles' }), []);
  });

  test('a reply-to on a stranger does not pull in the sender twice; a sent mail to 6+ people is ignored', () => {
    const many = Array.from({ length: 6 }, (_, i) => ({ name: '', address: `p${i}@x.com` }));
    const mail = [
      header({ id: '1', threadId: 'g', sent: false, from: { name: 'P0', address: 'p0@x.com' } }),
      header({ id: '2', threadId: 'g', sent: true, to: many, at: Date.parse('2026-12-01T19:00:00Z') }),
    ];
    assert.deepEqual(groupPeople(mail, { ownerEmail: OWNER_EMAIL, timeZone: 'America/Los_Angeles' }), []);
  });
});
