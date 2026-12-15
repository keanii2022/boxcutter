import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { accountStatuses, addTask, advanceRequest, approvePlan, awaitsPlanReview, canOpenAdmin, isPlanApproved, pendingRequests, removeTask, type Stamp } from './admin.ts';
import type { PortalState } from './types.ts';

const AT = '2026-12-14T09:00:00.000Z';
const stamp = (): Stamp => {
  let n = 0;
  return { id: () => `id${++n}`, at: AT };
};
const LABEL = { en: 'Ask for reviews', es: 'Pedir reseñas' };

function client(extra: Partial<PortalState> = {}): PortalState {
  return {
    version: 1,
    user: { firstName: 'Rosa', business: 'Tidy Nest', email: 'rosa@tidynest.example' },
    invite: null,
    onboarding: { step: 6, tasks: [], accounts: ['gmail', 'quickbooks'], cycle: 'monthly', morningAt: '08:00', done: true },
    plan: { id: 'jack', cycle: 'monthly', since: AT },
    paused: false,
    drafts: [],
    activity: [],
    chat: [],
    connections: [{ account: 'gmail', status: 'connected', scopes: [], at: AT }],
    level: 1,
    freedoms: [{ id: 'review-asks', label: 'Ask for reviews', detail: '', level: 2, on: false }],
    requests: [{ id: 'r1', freedomId: 'review-asks', signedName: 'Rosa Diaz', signedAt: AT, status: 'review' }],
    history: [],
    checklist: [],
    support: [],
    desk: {} as PortalState['desk'],
    ...extra,
  };
}

describe('canOpenAdmin', () => {
  test('the sample business opens it anywhere', () => {
    assert.equal(canOpenAdmin({ demo: true, production: true, adminParam: false }), true);
  });
  test('?admin opens it only outside production', () => {
    assert.equal(canOpenAdmin({ demo: false, production: false, adminParam: true }), true);
    assert.equal(canOpenAdmin({ demo: false, production: true, adminParam: true }), false);
  });
  test('a normal client never gets in', () => {
    assert.equal(canOpenAdmin({ demo: false, production: false, adminParam: false }), false);
  });
});

describe('plan approval', () => {
  test('a finished sign-up waits for Keani', () => {
    const s = client();
    assert.equal(isPlanApproved(s), false);
    assert.equal(awaitsPlanReview(s), true);
  });
  test('the sample business counts as approved', () => {
    assert.equal(isPlanApproved(client({ demo: true })), true);
  });
  test('approving sets the date and logs it to history and the feed', () => {
    const s = approvePlan(client(), stamp());
    assert.equal(s.planApprovedAt, AT);
    assert.equal(awaitsPlanReview(s), false);
    assert.equal(s.history[0].who, 'Keani');
    assert.deepEqual(s.history[0].text, { en: 'Approved your plan', es: 'Aprobó tu plan' });
    assert.equal(s.activity[0].kind, 'system');
  });
  test('approving twice changes nothing', () => {
    const once = approvePlan(client(), stamp());
    assert.equal(approvePlan(once, stamp()), once);
  });
});

describe('checklist tasks', () => {
  test('adds a trimmed task from Keani', () => {
    const s = addTask(client(), { title: '  Connect QuickBooks ', detail: ' So Jack sees invoices. ', href: '/portal/connect' }, stamp());
    assert.deepEqual(s.checklist, [{ id: 'id1', title: 'Connect QuickBooks', detail: 'So Jack sees invoices.', from: 'Keani', done: false, href: '/portal/connect' }]);
  });
  test('skips a blank title', () => {
    const s = client();
    assert.equal(addTask(s, { title: '   ', detail: 'x' }, stamp()), s);
  });
  test('leaves href off when there is none', () => {
    const s = addTask(client(), { title: 'Send a logo', detail: '' }, stamp());
    assert.equal('href' in s.checklist[0], false);
  });
  test('removes by id', () => {
    const s = addTask(client(), { title: 'A', detail: '' }, stamp());
    assert.deepEqual(removeTask(s, 'id1').checklist, []);
  });
});

describe('freedom requests', () => {
  test('review moves to testing and is logged, still off', () => {
    const s = advanceRequest(client(), 'r1', LABEL, stamp());
    assert.equal(s.requests[0].status, 'testing');
    assert.equal(s.freedoms[0].on, false);
    assert.deepEqual(s.history[0].text, { en: 'Started testing: Ask for reviews', es: 'Empezó a probar: Pedir reseñas' });
    assert.equal(s.activity.length, 0);
  });
  test('Mark live turns it on, logs Keani with the date, and tells the client', () => {
    const s = advanceRequest(advanceRequest(client(), 'r1', LABEL, stamp()), 'r1', LABEL, stamp());
    assert.equal(s.requests[0].status, 'live');
    assert.equal(s.freedoms[0].on, true);
    assert.equal(s.history[0].who, 'Keani');
    assert.equal(s.history[0].at, AT);
    assert.deepEqual(s.history[0].text, { en: 'Turned on: Ask for reviews', es: 'Activó: Pedir reseñas' });
    assert.equal(s.activity[0].kind, 'system');
    assert.deepEqual(pendingRequests(s), []);
  });
  test('a live or unknown request is left alone', () => {
    const live = client({ requests: [{ id: 'r1', freedomId: 'review-asks', signedName: 'Rosa Diaz', signedAt: AT, status: 'live' }] });
    assert.equal(advanceRequest(live, 'r1', LABEL, stamp()), live);
    const s = client();
    assert.equal(advanceRequest(s, 'nope', LABEL, stamp()), s);
  });
});

describe('accountStatuses', () => {
  test('lists connections plus picked accounts not started yet', () => {
    assert.deepEqual(accountStatuses(client()), [
      { account: 'gmail', status: 'connected', at: AT },
      { account: 'quickbooks', status: 'todo' },
    ]);
  });
});
