import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { beforeKeep, groupKept, mailtoHref, removePerson, restorePerson, undoKeep } from './people.ts';
import type { Customer } from './types.ts';

const person = (id: string, over: Partial<Customer> = {}): Customer =>
  ({ id, name: id, email: `${id}@example.com`, sources: ['gmail'], kept: true, ...over }) as Customer;
const seen = (kind: 'quote' | 'regular' | 'customer', lastAt: string) => ({ kind, days: 1, lastAt });

describe('red team: groupKept', () => {
  test('empty list gives three empty groups', () => {
    assert.deepEqual(groupKept([]), { quote: [], regular: [], customer: [] });
  });

  test('skipped (false) and undecided (null) people never show', () => {
    const g = groupKept([person('a', { kept: false }), person('b', { kept: null }), person('c')]);
    assert.deepEqual([...g.quote, ...g.regular, ...g.customer].map((c) => c.id), ['c']);
  });

  test('one bad lastAt (NaN in the sort) scrambles everyone else\'s newest-first order', () => {
    const g = groupKept([
      person('old', { mailSeen: seen('regular', '2026-01-01T00:00:00Z') }),
      person('bad', { mailSeen: seen('regular', 'not a date') }),
      person('new', { mailSeen: seen('regular', '2026-12-01T00:00:00Z') }),
      person('mid', { mailSeen: seen('regular', '2026-06-01T00:00:00Z') }),
    ]);
    assert.deepEqual(g.regular.filter((c) => c.id !== 'bad').map((c) => c.id), ['new', 'mid', 'old']);
  });

  test('an unknown mailSeen kind (older/newer synced row) crashes the whole Regulars screen', () => {
    const odd = person('x', { mailSeen: { kind: 'lead', days: 1, lastAt: '2026-12-01T00:00:00Z' } as unknown as Customer['mailSeen'] });
    assert.doesNotThrow(() => groupKept([odd]));
  });
});

describe('red team: undoing a sweep keep', () => {
  test('someone on the desk but not kept goes back to exactly how they were', () => {
    const before = person('ana', { kept: null, sources: ['square'], note: 'old note' });
    const desk = [person('x'), before];
    const undo = beforeKeep(desk, { id: 'sweep-ana', email: 'ANA@example.com' });
    const kept = desk.map((c) => (c.id === 'ana' ? { ...c, kept: true, sources: [...c.sources, 'gmail'] } : c)) as Customer[];
    assert.deepEqual(undoKeep(kept, undo), desk);
  });

  test('someone the keep added comes off again', () => {
    const desk = [person('x')];
    const undo = beforeKeep(desk, { id: 'new', email: 'new@example.com' });
    assert.deepEqual(undoKeep([...desk, person('new')], undo), desk);
  });
});

describe('red team: mailto links', () => {
  test('a plain address gets a mailto', () => {
    assert.equal(mailtoHref('ana@example.com'), 'mailto:ana@example.com');
    assert.equal(mailtoHref(' bo+shop@mail.example.co '), 'mailto:bo%2Bshop@mail.example.co');
  });

  test('anything that could add a bcc, subject or second address gets no link', () => {
    for (const bad of ['a@x.com?bcc=evil@x.com', 'a@x.com&subject=hi', 'a@x.com%0Abcc:evil@x.com', 'a@x.com,b@x.com', 'a@x.com\nbcc: e@x.com', 'not an email', '', undefined]) {
      assert.equal(mailtoHref(bad), null, String(bad));
    }
  });
});

describe('red team: remove and undo', () => {
  const list = [person('a'), person('b'), person('c')];

  test('remove then undo puts the person back in the same spot', () => {
    const { customers, removed } = removePerson(list, 'b');
    assert.deepEqual(restorePerson(customers, removed!).map((c) => c.id), ['a', 'b', 'c']);
  });

  test('removing someone who is not there changes nothing', () => {
    const r = removePerson(list, 'zzz');
    assert.equal(r.removed, null);
    assert.deepEqual(r.customers.map((c) => c.id), ['a', 'b', 'c']);
  });

  test('undo when they came back from a new sweep does not make a twin', () => {
    const { removed } = removePerson(list, 'b');
    assert.equal(restorePerson(list, removed!).filter((c) => c.id === 'b').length, 1);
  });

  test('undo after the list shrank (cloud sync dropped people) still lands, at the end', () => {
    const { removed } = removePerson(list, 'c');
    assert.deepEqual(restorePerson([], removed!).map((c) => c.id), ['c']);
  });

  test('two removes, then undo both (oldest toast first): original order is lost', () => {
    const one = removePerson(list, 'a');
    const two = removePerson(one.customers, 'b');
    const back = restorePerson(restorePerson(two.customers, one.removed!), two.removed!);
    assert.deepEqual(back.map((c) => c.id), ['a', 'b', 'c']);
  });

  test('two removes undone newest first restores order', () => {
    const one = removePerson(list, 'a');
    const two = removePerson(one.customers, 'b');
    const back = restorePerson(restorePerson(two.customers, two.removed!), one.removed!);
    assert.deepEqual(back.map((c) => c.id), ['a', 'b', 'c']);
  });

  test('every undo order of three removes out of four restores the original order', () => {
    const four = [person('a'), person('b'), person('c'), person('d')];
    for (const removeOrder of [['b', 'c', 'a'], ['c', 'b', 'd'], ['d', 'a', 'c']]) {
      let customers = four;
      const removals = removeOrder.map((id) => {
        const r = removePerson(customers, id);
        customers = r.customers;
        return r.removed!;
      });
      for (const undoOrder of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
        const back = undoOrder.reduce((list, i) => restorePerson(list, removals[i], removals), customers);
        assert.deepEqual(back.map((c) => c.id), ['a', 'b', 'c', 'd'], `${removeOrder} undo ${undoOrder}`);
      }
    }
  });

  test('removing does not touch the input array', () => {
    const copy = [...list];
    removePerson(copy, 'a');
    assert.deepEqual(copy.map((c) => c.id), ['a', 'b', 'c']);
  });
});
