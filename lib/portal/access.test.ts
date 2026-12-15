import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { canOpen, jackChats, jackRuns, jackSweeps, jackWorksFor, keaniSetConnected, markTicketHandled, requestConnection, syncSignedIn, withoutFakeConnections } from './access.ts';
import type { Connection, PortalState } from './types.ts';

const AT = '2026-12-14T09:00:00.000Z';
const owner = (over: Partial<PortalState> = {}): PortalState =>
  ({ demo: undefined, planApprovedAt: undefined, connections: [], ...over }) as unknown as PortalState;
const free = owner();
const approved = owner({ planApprovedAt: AT });
const sample = owner({ demo: true });

describe('who opens what', () => {
  test('free owners get home, the free tools and account basics', () => {
    for (const path of ['/portal', '/portal/desk', '/portal/desk/replies', '/portal/desk/quote', '/portal/desk/review-card', '/portal/desk/idea', '/portal/account', '/portal/welcome']) {
      assert.equal(canOpen(path, free), true, path);
    }
  });

  test('nobody real opens Jack’s scripted screens, approved or not', () => {
    for (const path of ['/portal/permissions', '/portal/desk/leads', '/portal/desk/quotes', '/portal/desk/reviews', '/portal/desk/posts', '/portal/desk/money']) {
      assert.equal(canOpen(path, free), false, path);
      assert.equal(canOpen(path, approved), false, path);
      assert.equal(canOpen(path, sample), true, path);
    }
  });

  test('Jack’s chat opens for the sample, or a real owner once a live wire is connected', () => {
    const gmail = owner({ planApprovedAt: AT, connections: [{ account: 'gmail', status: 'connected', scopes: [], signedIn: true }] as Connection[] });
    const notLiveYet = owner({ planApprovedAt: AT, connections: [{ account: 'square', status: 'connected', scopes: [], byKeani: true }] as Connection[] });
    const asked = owner({ planApprovedAt: AT, connections: [{ account: 'gmail', status: 'todo', scopes: [] }] as Connection[] });
    assert.equal(canOpen('/portal/chat', sample), true);
    assert.equal(canOpen('/portal/chat', gmail), true);
    assert.equal(canOpen('/portal/chat', free), false);
    assert.equal(canOpen('/portal/chat', notLiveYet), false);
    assert.equal(canOpen('/portal/chat', asked), false);
    assert.equal(jackChats(gmail), true);
    assert.equal(jackRuns(gmail), false);
  });

  test('the inbox sweep opens for the sample, or a real owner with Gmail connected', () => {
    const gmail = owner({ planApprovedAt: AT, connections: [{ account: 'gmail', status: 'connected', scopes: [], signedIn: true }] as Connection[] });
    const square = owner({ planApprovedAt: AT, connections: [{ account: 'square', status: 'connected', scopes: [], byKeani: true }] as Connection[] });
    const asked = owner({ planApprovedAt: AT, connections: [{ account: 'gmail', status: 'todo', scopes: [] }] as Connection[] });
    assert.equal(canOpen('/portal/sweep', sample), true);
    assert.equal(canOpen('/portal/sweep', gmail), true);
    assert.equal(jackSweeps(gmail), true);
    for (const state of [free, approved, square, asked]) assert.equal(canOpen('/portal/sweep', state), false);
  });

  test('regulars: the sample’s scripted screen, or a real owner’s kept people once Gmail is connected', () => {
    const gmail = owner({ planApprovedAt: AT, connections: [{ account: 'gmail', status: 'connected', scopes: [], signedIn: true }] as Connection[] });
    const square = owner({ planApprovedAt: AT, connections: [{ account: 'square', status: 'connected', scopes: [], byKeani: true }] as Connection[] });
    const asked = owner({ planApprovedAt: AT, connections: [{ account: 'gmail', status: 'todo', scopes: [] }] as Connection[] });
    assert.equal(canOpen('/portal/desk/regulars', sample), true);
    assert.equal(canOpen('/portal/desk/regulars', gmail), true);
    for (const state of [free, approved, square, asked]) assert.equal(canOpen('/portal/desk/regulars', state), false);
  });

  test('the free quote maker is not mistaken for Jack’s quotes', () => {
    assert.equal(canOpen('/portal/desk/quote', free), true);
    assert.equal(canOpen('/portal/desk/quotes', free), false);
  });

  test('picking accounts waits for an approved plan', () => {
    assert.equal(canOpen('/portal/connect', free), false);
    assert.equal(canOpen('/portal/connect', approved), true);
  });

  test('only the sample business runs Jack', () => {
    assert.equal(jackRuns(free), false);
    assert.equal(jackRuns(approved), false);
    assert.equal(jackRuns(sample), true);
  });

  test("a real owner's Needs you turns on with their first live account, never on the sample", () => {
    assert.equal(jackWorksFor(approved, []), false);
    assert.equal(jackWorksFor(approved, ['gmail']), true);
    assert.equal(jackWorksFor(sample, ['gmail']), false);
  });
});

describe('connections', () => {
  const fake: Connection = { account: 'quickbooks', status: 'connected', scopes: ['See invoices'], at: AT };
  const real: Connection = { account: 'gmail', status: 'connected', scopes: ['Read new email'], at: AT, byKeani: true };

  test('a button-press "connected" goes back to to-do on a real account', () => {
    const cleaned = withoutFakeConnections(owner({ connections: [fake, real] }));
    assert.deepEqual(cleaned.connections, [{ account: 'quickbooks', status: 'todo', scopes: [] }, real]);
  });

  test('the sample keeps its made-up connections, and clean states pass through untouched', () => {
    const demo = owner({ demo: true, connections: [fake] });
    assert.equal(withoutFakeConnections(demo), demo);
    const clean = owner({ connections: [real] });
    assert.equal(withoutFakeConnections(clean), clean);
  });

  test('asking Keani marks the request without claiming a connection', () => {
    const next = requestConnection(owner({ connections: [{ account: 'quickbooks', status: 'todo', scopes: [] }] }), 'quickbooks', AT);
    assert.deepEqual(next.connections[0], { account: 'quickbooks', status: 'todo', scopes: [], requestedAt: AT });
  });

  test('Keani’s mark survives the cleanup; taking it back returns to to-do', () => {
    const marked = keaniSetConnected(owner({ connections: [{ account: 'quickbooks', status: 'todo', scopes: [], requestedAt: AT }] }), 'quickbooks', true, ['See invoices'], AT);
    assert.equal(withoutFakeConnections(marked), marked);
    assert.equal(marked.connections[0].status, 'connected');
    const undone = keaniSetConnected(marked, 'quickbooks', false, [], AT);
    assert.deepEqual(undone.connections[0], { account: 'quickbooks', status: 'todo', scopes: [] });
  });
});

describe('accounts the owner signs in to themself', () => {
  test('the page Google sends people back to opens for anyone; the accounts screen still needs approval', () => {
    assert.equal(canOpen('/portal/connected', free), true);
    assert.equal(canOpen('/portal/connect', free), false);
    assert.equal(canOpen('/portal/connect', approved), true);
  });

  const todo: Connection = { account: 'gmail', status: 'todo', scopes: [] };

  test('connected on the server shows connected here, and survives the fake-mark cleanup', () => {
    const next = syncSignedIn(owner({ connections: [todo] }), 'gmail', true, ['Read new email'], AT);
    assert.deepEqual(next.connections, [{ account: 'gmail', status: 'connected', scopes: ['Read new email'], at: AT, signedIn: true }]);
    assert.equal(withoutFakeConnections(next), next);
    assert.equal(syncSignedIn(next, 'gmail', true, ['Read new email'], AT), next);
  });

  test('gone from the server: a self sign-in goes back to to-do, Keani’s own mark stays', () => {
    const signed = syncSignedIn(owner({ connections: [todo] }), 'gmail', true, ['Read new email'], AT);
    assert.deepEqual(syncSignedIn(signed, 'gmail', false, [], AT).connections, [todo]);
    const byKeani = keaniSetConnected(owner({ connections: [todo] }), 'gmail', true, ['Read new email'], AT);
    assert.equal(syncSignedIn(byKeani, 'gmail', false, [], AT), byKeani);
  });
});

describe('Keani’s side', () => {
  test('marking an account picked during sign-up adds it', () => {
    const next = keaniSetConnected(owner({ connections: [] }), 'gmail', true, ['Read new email'], AT);
    assert.deepEqual(next.connections, [{ account: 'gmail', status: 'connected', scopes: ['Read new email'], at: AT, byKeani: true }]);
  });

  test('a Help message gets marked handled', () => {
    const ticket = { id: 't1', at: AT, text: 'Hi', urgent: false, actions: [], status: 'open' as const };
    const next = markTicketHandled(owner({ support: [ticket] }), 't1');
    assert.equal(next.support[0].status, 'handled');
  });
});
