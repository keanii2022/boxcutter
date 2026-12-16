import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { canOpen, jackChats, jackSweeps, keaniSetConnected, syncSignedIn, withoutFakeConnections } from './access.ts';
import type { Connection, PortalState } from './types.ts';

const AT = '2026-12-15T09:00:00.000Z';
const owner = (over: Partial<PortalState> = {}): PortalState =>
  ({ demo: undefined, planApprovedAt: AT, connections: [], ...over }) as unknown as PortalState;
const gmailSignedIn: Connection = { account: 'gmail', status: 'connected', scopes: [], at: AT, signedIn: true };
const gmailOwner = owner({ connections: [gmailSignedIn] });
const free = owner({ planApprovedAt: undefined });

const SAMPLE_ONLY = ['leads', 'quotes', 'reviews', 'posts', 'money'];

describe('red team: sample-only screens stay shut for real owners, even with Gmail live', () => {
  test('every scripted desk screen, with trailing slash and sub-paths', () => {
    for (const screen of SAMPLE_ONLY) {
      for (const path of [`/portal/desk/${screen}`, `/portal/desk/${screen}/`, `/portal/desk/${screen}/x`, `/portal/desk/${screen}/x/y`]) {
        assert.equal(canOpen(path, gmailOwner), false, path);
        assert.equal(canOpen(path, free), false, path);
      }
    }
  });

  test('permissions and its sub-paths', () => {
    for (const path of ['/portal/permissions', '/portal/permissions/', '/portal/permissions/gmail']) {
      assert.equal(canOpen(path, gmailOwner), false, path);
    }
  });

  test('regulars sub-paths follow the sweep rule, not open to everyone', () => {
    for (const path of ['/portal/desk/regulars/', '/portal/desk/regulars/x', '/portal/sweep/', '/portal/sweep/again', '/portal/chat/']) {
      assert.equal(canOpen(path, free), false, path);
      assert.equal(canOpen(path, gmailOwner), true, path);
    }
  });

  test('a revoked or to-do Gmail opens nothing of Jack\'s', () => {
    for (const status of ['revoked', 'todo'] as const) {
      const st = owner({ connections: [{ account: 'gmail', status, scopes: [] }] });
      assert.equal(jackChats(st), false, status);
      assert.equal(jackSweeps(st), false, status);
      assert.equal(canOpen('/portal/desk/regulars', st), false, status);
    }
  });

  test('a calendar-only connection is not a Gmail wire', () => {
    const st = owner({ connections: [{ account: 'google-calendar', status: 'connected', scopes: [], signedIn: true }] as Connection[] });
    assert.equal(jackSweeps(st), false);
    assert.equal(jackChats(st), false);
  });

  test('a Gmail "connected" mark nobody really set (no signedIn, no byKeani) still opens chat, sweep and regulars', () => {
    // withoutFakeConnections only runs on load and cloud replace; canOpen trusts any connected mark it is handed.
    const fake = owner({ connections: [{ account: 'gmail', status: 'connected', scopes: ['read'], at: AT }] });
    assert.equal(jackChats(fake), false);
    assert.equal(jackSweeps(fake), false);
    assert.equal(canOpen('/portal/desk/regulars', fake), false);
  });

  test('a state with no connections array (old or partial cloud row) crashes canOpen instead of closing the door', () => {
    const noArray = { demo: undefined, planApprovedAt: AT } as unknown as PortalState;
    assert.doesNotThrow(() => canOpen('/portal/chat', noArray));
    assert.doesNotThrow(() => canOpen('/portal/sweep', noArray));
  });
});

describe('red team: withoutFakeConnections / syncSignedIn / keaniSetConnected edges', () => {
  test('missing connections array passes through untouched', () => {
    const noArray = { demo: undefined } as unknown as PortalState;
    assert.equal(withoutFakeConnections(noArray), noArray);
  });

  test('a revoked mark is not "fake" and is left alone', () => {
    const st = owner({ connections: [{ account: 'gmail', status: 'revoked', scopes: [], at: AT }] });
    assert.equal(withoutFakeConnections(st), st);
  });

  test('cleaning a fake gmail mark closes the Jack screens', () => {
    const st = withoutFakeConnections(owner({ connections: [{ account: 'gmail', status: 'connected', scopes: ['read'], at: AT }] }));
    assert.equal(jackSweeps(st), false);
    assert.equal(jackChats(st), false);
  });

  test('server says connected while the card is fake: it becomes a real signed-in mark', () => {
    const st = syncSignedIn(owner({ connections: [{ account: 'gmail', status: 'connected', scopes: [], at: AT }] }), 'gmail', true, ['Read'], AT);
    assert.deepEqual(st.connections, [{ account: 'gmail', status: 'connected', scopes: ['Read'], at: AT, signedIn: true }]);
  });

  test('server revokes a sign-in from a revoked card: nothing breaks, stays closed', () => {
    const st = owner({ connections: [{ account: 'gmail', status: 'revoked', scopes: [] }] });
    assert.equal(syncSignedIn(st, 'gmail', false, [], AT), st);
  });

  test('duplicate gmail rows: server revokes, but the second (signed-in) row keeps chat and sweep open', () => {
    const dup = owner({ connections: [{ account: 'gmail', status: 'todo', scopes: [] }, gmailSignedIn] });
    const after = syncSignedIn(dup, 'gmail', false, [], AT);
    assert.equal(jackSweeps(after), false);
    assert.equal(jackChats(after), false);
  });

  test('keaniSetConnected on duplicates leaves no stray connected row when taking the mark back', () => {
    const dup = owner({ connections: [gmailSignedIn, { ...gmailSignedIn, signedIn: undefined, byKeani: true }] });
    const after = keaniSetConnected(dup, 'gmail', false, [], AT);
    assert.equal(jackSweeps(after), false);
  });

  test('keaniSetConnected adds the row when the account is missing', () => {
    const after = keaniSetConnected(owner(), 'gmail', true, ['Read'], AT);
    assert.equal(jackSweeps(after), true);
    assert.equal(after.connections.length, 1);
  });
});
