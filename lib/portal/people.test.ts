import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { groupKept, removePerson, restorePerson } from './people.ts';
import type { Customer } from './types.ts';

const person = (id: string, over: Partial<Customer> = {}): Customer => ({ id, name: id, email: `${id}@example.com`, sources: ['gmail'], kept: true, ...over });
const seen = (kind: 'quote' | 'regular' | 'customer', lastAt: string) => ({ mailSeen: { kind, days: 1, lastAt } });

describe('your people', () => {
  test('groups kept people by what the mail showed, newest first', () => {
    const groups = groupKept([
      person('ana', seen('regular', '2026-12-01T10:00:00.000Z')),
      person('bo', seen('regular', '2026-12-10T10:00:00.000Z')),
      person('cy', seen('quote', '2026-12-05T10:00:00.000Z')),
      person('di', seen('customer', '2026-11-20T10:00:00.000Z')),
    ]);
    assert.deepEqual(groups.quote.map((c) => c.id), ['cy']);
    assert.deepEqual(groups.regular.map((c) => c.id), ['bo', 'ana']);
    assert.deepEqual(groups.customer.map((c) => c.id), ['di']);
  });

  test('skipped or unswiped people stay out; kept without mail details count as past customers', () => {
    const groups = groupKept([person('ana', { kept: false }), person('bo', { kept: null }), person('cy')]);
    assert.deepEqual([...groups.quote, ...groups.regular].length, 0);
    assert.deepEqual(groups.customer.map((c) => c.id), ['cy']);
  });

  test('remove then undo puts them back in the same spot', () => {
    const list = [person('ana'), person('bo'), person('cy')];
    const { customers, removed } = removePerson(list, 'bo');
    assert.deepEqual(customers.map((c) => c.id), ['ana', 'cy']);
    assert.ok(removed);
    assert.deepEqual(restorePerson(customers, removed).map((c) => c.id), ['ana', 'bo', 'cy']);
  });

  test('removing someone not there changes nothing; undo never doubles a person', () => {
    const list = [person('ana')];
    assert.equal(removePerson(list, 'zed').removed, null);
    const { removed } = removePerson(list, 'ana');
    assert.ok(removed);
    assert.deepEqual(restorePerson(list, removed).map((c) => c.id), ['ana']);
  });
});
