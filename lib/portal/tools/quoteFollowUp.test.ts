import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { dueDate, invoiceBalance, invoiceNumber, needsNudge, newInvoice, nudgeMessage, type NudgeInput } from './quoteFollowUp.ts';

const now = new Date('2026-12-14T12:00:00Z');
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();

describe('needsNudge', () => {
  test('asks once a sent quote has gone 3 days without an answer', () => {
    assert.equal(needsNudge({ status: 'sent', sentAt: daysAgo(3) }, now), true);
    assert.equal(needsNudge({ status: 'sent', sentAt: daysAgo(2.9) }, now), false);
  });

  test('never asks about quotes marked sent before follow-ups existed', () => {
    assert.equal(needsNudge({ status: 'sent' }, now), false);
  });

  test('stops once they answer or the owner dismisses it', () => {
    assert.equal(needsNudge({ status: 'accepted', sentAt: daysAgo(10) }, now), false);
    assert.equal(needsNudge({ status: 'lost', sentAt: daysAgo(10) }, now), false);
    assert.equal(needsNudge({ status: 'sent', sentAt: daysAgo(10), nudgeOff: true }, now), false);
  });

  test('waits another 3 days after a nudge', () => {
    assert.equal(needsNudge({ status: 'sent', sentAt: daysAgo(10), nudgedAt: daysAgo(1) }, now), false);
    assert.equal(needsNudge({ status: 'sent', sentAt: daysAgo(10), nudgedAt: daysAgo(3) }, now), true);
  });
});

describe('nudgeMessage', () => {
  const base: NudgeInput = {
    customerName: 'Maria Lopez', number: 'Q-0012', firstItem: 'Replace kitchen faucet', link: 'https://example.com/q#abc',
    owner: 'Rio', business: 'Rio Plumbing', lang: 'en',
  };

  test('reads like a person checking in, with the link on its own', () => {
    assert.equal(
      nudgeMessage(base),
      'Hi Maria, just checking in on the quote I sent over (Q-0012: Replace kitchen faucet). Here it is again: https://example.com/q#abc'
        + '\n\nAny questions, or anything you’d like changed? Just reply here.\n\nThanks, Rio, Rio Plumbing',
    );
  });

  test('Spanish in tú voice, with the right word for an estimate', () => {
    const text = nudgeMessage({ ...base, lang: 'es', docType: 'estimate' });
    assert.match(text, /^Hola, Maria, solo quería saber cómo vas con el presupuesto que te mandé \(Q-0012: Replace kitchen faucet\)\./);
    assert.match(text, /responde aquí\.\n\nGracias, Rio, Rio Plumbing$/);
  });

  test('leaves out the link line while the link is still being made, and never adds the Boxcutter footer', () => {
    const text = nudgeMessage({ ...base, link: '' });
    assert.doesNotMatch(text, /Here it is again/);
    assert.doesNotMatch(nudgeMessage(base), /Boxcutter/i);
  });
});

describe('invoice', () => {
  test('numbers follow the quote', () => {
    assert.equal(invoiceNumber('Q-0012'), 'INV-0012');
    assert.equal(invoiceNumber('Q-12345'), 'INV-12345');
  });

  test('starts due on receipt, then counts days from when it was made', () => {
    const invoice = newInvoice('Q-0003', '2026-12-14T12:00:00.000Z');
    assert.equal(dueDate(invoice), null);
    assert.equal(dueDate({ ...invoice, dueDays: 14 }), '2026-12-28T12:00:00.000Z');
  });

  test('takes the deposit off the balance, and paid leaves nothing', () => {
    assert.equal(invoiceBalance(50_000, 10_000, false), 40_000);
    assert.equal(invoiceBalance(50_000, 0, false), 50_000);
    assert.equal(invoiceBalance(50_000, 10_000, true), 0);
  });
});
