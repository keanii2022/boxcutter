import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { canSync, changeRemote, createSyncQueue, forServer, merge3, mergeFirst, mergeStates, same, syncOnce, type Remote, type Row, type SyncDeps, type SyncMeta } from './sync.ts';
import type { Draft, HistoryEvent, PortalState } from './types.ts';

const EMAIL = 'owner@plumbing.example';
const UID = 'user-1';

function owner(extra: Partial<PortalState> = {}): PortalState {
  return {
    version: 1,
    user: { firstName: 'Ana', business: 'Pipe Dream Plumbing', email: EMAIL },
    invite: null,
    onboarding: { step: 6, tasks: ['quotes'], accounts: ['gmail'], cycle: 'monthly', morningAt: '08:00', done: true },
    plan: null,
    paused: false,
    drafts: [],
    activity: [],
    chat: [],
    connections: [],
    level: 1,
    freedoms: [],
    requests: [],
    history: [],
    checklist: [],
    support: [],
    desk: { sweep: { status: 'never', sources: [], range: '1y', found: { clients: 0, regulars: 0, quotes: 0, unpaid: 0, reviews: 0 } }, customers: [], leads: [], quotes: [], reviews: [], reviewAsks: [], posts: [], missedCalls: [] },
    ...extra,
  };
}

const draft = (id: string, body = `draft ${id}`): Draft => ({ id, kind: 'text', to: 'A customer', channel: 'gmail', body, why: 'test', createdAt: '2026-12-14T09:00:00.000Z', status: 'waiting' });
const event = (id: string): HistoryEvent => ({ id, at: '2026-12-14T09:00:00.000Z', who: 'you', text: { en: id, es: id } });

describe('who syncs', () => {
  test('a signed-in owner syncs, matching the session email in any case', () => {
    assert.equal(canSync(owner(), 'Owner@Plumbing.example'), true);
  });
  test('the ?demo sample never syncs, even with a session', () => {
    assert.equal(canSync(owner({ demo: true }), EMAIL), false);
  });
  test('the sample desk handed to someone waiting on Keani does not sync', () => {
    const sample = owner({ demo: true, user: { firstName: 'Sam', business: 'Bright Paws', email: 'sam@brightpaws.example' } });
    assert.equal(canSync(sample, EMAIL), false);
  });
  test('signed out, no session, or another person\'s save: no sync', () => {
    assert.equal(canSync(owner({ signedOut: true }), EMAIL), false);
    assert.equal(canSync(owner(), null), false);
    assert.equal(canSync(owner(), 'someone@else.example'), false);
    assert.equal(canSync(owner({ user: null }), EMAIL), false);
  });
  test('signed-out stays on the phone', () => {
    assert.equal('signedOut' in forServer(owner({ signedOut: false })), false);
  });
});

describe('same', () => {
  test('ignores key order and missing-vs-undefined, like jsonb does', () => {
    assert.equal(same({ a: 1, b: { c: 2 } }, { b: { c: 2 }, a: 1 }), true);
    assert.equal(same({ a: 1, b: undefined }, { a: 1 }), true);
    assert.equal(same([1, 2], [2, 1]), false);
  });
});

describe('merge rules (two phones, one owner)', () => {
  test('a change on one phone wins over no change on the other', () => {
    const base = owner();
    const local = owner({ paused: true });
    const server = owner({ level: 2 });
    const merged = mergeStates(base, local, server);
    assert.equal(merged.paused, true);
    assert.equal(merged.level, 2);
  });

  test('both phones changed one setting: this phone wins', () => {
    const merged = mergeStates(owner(), owner({ level: 3 }), owner({ level: 2 }));
    assert.equal(merged.level, 3);
  });

  test('different fields inside one object both survive', () => {
    const base = owner();
    const local = owner({ onboarding: { ...base.onboarding, morningAt: '07:00' } });
    const server = owner({ onboarding: { ...base.onboarding, cycle: 'yearly' } });
    const merged = mergeStates(base, local, server);
    assert.equal(merged.onboarding.morningAt, '07:00');
    assert.equal(merged.onboarding.cycle, 'yearly');
  });

  test('new records from both phones are kept, newest-first order holds', () => {
    const base = owner({ history: [event('h1')] });
    const local = owner({ history: [event('mine'), event('h1')] });
    const server = owner({ history: [event('theirs'), event('h1')] });
    const ids = mergeStates(base, local, server).history.map((h) => h.id);
    assert.deepEqual(ids.sort(), ['h1', 'mine', 'theirs']);
    assert.equal(ids.length, 3);
  });

  test('a server-only record lands next to its neighbour', () => {
    const base = owner({ checklist: [] });
    const t = (id: string) => ({ id, title: id, detail: '', from: 'Keani' as const, done: false });
    const local = owner({ checklist: [t('a'), t('b')] });
    const server = owner({ checklist: [t('a'), t('c')] });
    assert.deepEqual(mergeStates(owner({ checklist: [t('a')] }), local, server).checklist.map((x) => x.id), ['a', 'c', 'b']);
    assert.deepEqual(mergeStates(base, owner({ checklist: [t('b')] }), owner({ checklist: [t('c')] })).checklist.map((x) => x.id), ['c', 'b']);
  });

  test('a delete on one phone sticks when the other did not touch it', () => {
    const base = owner({ drafts: [draft('d1'), draft('d2')] });
    const local = owner({ drafts: [draft('d2')] });
    const server = owner({ drafts: [draft('d1'), draft('d2'), draft('d3')] });
    assert.deepEqual(mergeStates(base, local, server).drafts.map((d) => d.id), ['d2', 'd3']);
    // And the other way round: deleted on the server.
    assert.deepEqual(mergeStates(base, owner({ drafts: [draft('d1'), draft('d2')] }), owner({ drafts: [draft('d2')] })).drafts.map((d) => d.id), ['d2']);
  });

  test('an edit beats a delete, so typed work is never lost', () => {
    const base = owner({ drafts: [draft('d1')] });
    const edited = owner({ drafts: [draft('d1', 'new words')] });
    assert.equal(mergeStates(base, edited, owner({ drafts: [] })).drafts[0]?.body, 'new words');
    assert.equal(mergeStates(base, owner({ drafts: [] }), edited).drafts[0]?.body, 'new words');
  });

  test('one record edited on both phones merges field by field', () => {
    const base = owner({ drafts: [draft('d1')] });
    const local = owner({ drafts: [{ ...draft('d1'), status: 'approved' }] });
    const server = owner({ drafts: [{ ...draft('d1'), body: 'fixed typo' }] });
    const d = mergeStates(base, local, server).drafts[0]!;
    assert.equal(d.status, 'approved');
    assert.equal(d.body, 'fixed typo');
  });

  test('a quote edited on both phones keeps the newer edit whole', () => {
    const quote = (updatedAt: string, note: string) => ({ id: 'q1', number: 'Q-0001', updatedAt, note });
    const base = { quotes: [quote('2026-12-14T08:00:00Z', 'first')] };
    const local = { quotes: [quote('2026-12-14T09:00:00Z', 'phone')] };
    const server = { quotes: [quote('2026-12-14T10:00:00Z', 'laptop')] };
    assert.equal((merge3(base, local, server) as typeof base).quotes[0]!.note, 'laptop');
    assert.equal((merge3(base, server, local) as typeof base).quotes[0]!.note, 'laptop');
  });

  test('the quote counter takes the higher number so no number is reused', () => {
    assert.deepEqual(merge3({ quoteCounter: 4 }, { quoteCounter: 5 }, { quoteCounter: 6 }), { quoteCounter: 6 });
    assert.deepEqual(merge3({ quoteCounter: 4 }, { quoteCounter: 7 }, { quoteCounter: 6 }), { quoteCounter: 7 });
  });

  test('this phone keeps its own signed-in flag', () => {
    const merged = mergeStates(owner(), owner({ signedOut: false }), forServer(owner()));
    assert.equal(merged.signedOut, false);
  });
});

describe('first sync on a new phone', () => {
  test('the server wins, but free-tool quotes and an invite brought in at sign-up stay', () => {
    const fresh = owner({ onboarding: { step: 0, tasks: [], accounts: [], cycle: 'monthly', morningAt: '08:00', done: false }, user: { firstName: '', business: '', email: EMAIL }, invite: 'founding-gift', freeTools: { quotes: [{ id: 'tool-q' } as never], quoteCounter: 1 } });
    const server = owner({ freeTools: { quotes: [{ id: 'saved-q' } as never], quoteCounter: 3 } });
    const merged = mergeStates(null, fresh, server);
    assert.equal(merged.onboarding.done, true);
    assert.equal(merged.user?.firstName, 'Ana');
    assert.equal(merged.user?.business, 'Pipe Dream Plumbing');
    assert.equal(merged.invite, 'founding-gift');
    assert.deepEqual(merged.freeTools?.quotes?.map((q) => q.id).sort(), ['saved-q', 'tool-q']);
    assert.equal(merged.freeTools?.quoteCounter, 3);
  });
  test('shared records take the server copy', () => {
    assert.deepEqual(mergeFirst({ list: [{ id: 'a', v: 'phone' }] }, { list: [{ id: 'a', v: 'server' }] }), { list: [{ id: 'a', v: 'server' }] });
  });
});

// ---- the engine, against a fake server ----

class FakeServer implements Remote {
  rows = new Map<string, Row>();
  pulls = 0;
  pushes = 0;
  offline = false;
  /** Runs once, between this phone's pull and its push: another phone saving at the worst moment. */
  beforeNextPush: (() => void) | null = null;
  async pull(userId: string) {
    if (this.offline) throw new Error('offline');
    this.pulls++;
    const row = this.rows.get(userId);
    return row ? structuredClone(row) : null;
  }
  async push(userId: string, state: PortalState, baseRev: number | null) {
    if (this.offline) throw new Error('offline');
    this.pushes++;
    const sneak = this.beforeNextPush;
    this.beforeNextPush = null;
    sneak?.();
    const row = this.rows.get(userId);
    if (baseRev === null ? row : row?.rev !== baseRev) return { ok: false as const };
    const rev = (row?.rev ?? 0) + 1;
    this.rows.set(userId, { state: structuredClone(state), rev });
    return { ok: true as const, rev };
  }
  /** A save from another phone, straight onto the row. */
  write(state: PortalState) {
    const row = this.rows.get(UID);
    this.rows.set(UID, { state: forServer(structuredClone(state)), rev: (row?.rev ?? 0) + 1 });
  }
}

function phone(server: FakeServer, start: PortalState, email: string | null = EMAIL, startMeta: SyncMeta | null = null) {
  let state = start;
  let meta: SyncMeta | null = startMeta;
  const deps: SyncDeps = {
    remote: server,
    session: async () => (email ? { id: UID, email } : null),
    getState: () => state,
    setState: (next) => { state = next; },
    loadMeta: () => meta,
    saveMeta: (m) => { meta = structuredClone(m); },
  };
  return {
    sync: () => syncOnce(deps),
    get state() { return state; },
    edit: (change: (s: PortalState) => PortalState) => { state = change(state); },
    get meta() { return meta; },
  };
}

describe('sync engine', () => {
  test('first save makes the row; a new phone pulls it down', async () => {
    const server = new FakeServer();
    const a = phone(server, owner({ paused: true }));
    assert.equal(await a.sync(), 'synced');
    assert.equal(server.rows.get(UID)?.state.paused, true);

    const fresh = owner({ user: { firstName: '', business: '', email: EMAIL }, onboarding: { step: 0, tasks: [], accounts: [], cycle: 'monthly', morningAt: '08:00', done: false } });
    const b = phone(server, fresh);
    await b.sync();
    assert.equal(b.state.paused, true);
    assert.equal(b.state.onboarding.done, true);
    assert.equal(b.state.user?.business, 'Pipe Dream Plumbing');
  });

  test('the demo sample never touches the server', async () => {
    const server = new FakeServer();
    const demo = phone(server, owner({ demo: true }));
    assert.equal(await demo.sync(), 'skipped');
    assert.equal(server.pulls + server.pushes, 0);
  });

  test('no session (signed out, or keys missing): nothing is sent', async () => {
    const server = new FakeServer();
    assert.equal(await phone(server, owner(), null).sync(), 'skipped');
    assert.equal(await phone(server, owner({ signedOut: true })).sync(), 'skipped');
    assert.equal(server.pulls + server.pushes, 0);
  });

  test('nothing new here: pull only, no push', async () => {
    const server = new FakeServer();
    const a = phone(server, owner());
    await a.sync();
    const pushes = server.pushes;
    await a.sync();
    assert.equal(server.pushes, pushes);
  });

  test('two phones editing in turn end up the same', async () => {
    const server = new FakeServer();
    const a = phone(server, owner());
    await a.sync();
    const b = phone(server, owner());
    await b.sync();
    a.edit((s) => ({ ...s, drafts: [draft('from-a'), ...s.drafts] }));
    b.edit((s) => ({ ...s, history: [event('from-b'), ...s.history] }));
    await a.sync();
    await b.sync();
    await a.sync();
    assert.ok(same(forServer(a.state), forServer(b.state)));
    assert.deepEqual(a.state.drafts.map((d) => d.id), ['from-a']);
    assert.deepEqual(a.state.history.map((h) => h.id), ['from-b']);
  });

  test('losing the race to another phone pulls, merges and saves again', async () => {
    const server = new FakeServer();
    const a = phone(server, owner());
    await a.sync();
    a.edit((s) => ({ ...s, paused: true }));
    server.beforeNextPush = () => server.write({ ...server.rows.get(UID)!.state, level: 2 });
    assert.equal(await a.sync(), 'synced');
    const saved = server.rows.get(UID)!.state;
    assert.equal(saved.paused, true);
    assert.equal(saved.level, 2);
    assert.equal(a.state.level, 2);
  });

  test('offline: the error comes back, the phone keeps its change, and it goes up later', async () => {
    const server = new FakeServer();
    const a = phone(server, owner());
    await a.sync();
    a.edit((s) => ({ ...s, paused: true }));
    server.offline = true;
    await assert.rejects(a.sync());
    assert.equal(a.state.paused, true);
    server.offline = false;
    await a.sync();
    assert.equal(server.rows.get(UID)?.state.paused, true);
  });

  test('a row saved by a newer portal version is left alone', async () => {
    const server = new FakeServer();
    server.rows.set(UID, { state: { ...owner(), version: 2 } as unknown as PortalState, rev: 5 });
    const a = phone(server, owner({ paused: true }));
    assert.equal(await a.sync(), 'stopped');
    assert.equal(server.pushes, 0);
    assert.equal(a.state.paused, true);
  });

  test('another owner\'s sync record on this phone is ignored: first-sync rules, server wins', async () => {
    const server = new FakeServer();
    server.write(owner({ level: 2 }));
    const leftover: SyncMeta = { userId: 'someone-else', rev: 9, base: owner({ level: 2 }) };
    const a = phone(server, owner({ level: 3 }), EMAIL, leftover);
    await a.sync();
    assert.equal(a.state.level, 2);
    assert.equal(a.meta?.userId, UID);
    assert.equal(a.meta?.rev, 1);
  });
});

describe('Keani’s admin view saving to a client', () => {
  const approve = (s: PortalState): PortalState => ({ ...s, planApprovedAt: '2026-12-14T10:00:00.000Z', history: [event('approved'), ...s.history] });

  test('a change lands on the server and the owner’s phone picks it up, keeping its own edits', async () => {
    const server = new FakeServer();
    const ana = phone(server, owner());
    await ana.sync();
    ana.edit((s) => ({ ...s, paused: true }));

    const row = await changeRemote(server, UID, approve);
    assert.equal(row.state.planApprovedAt, '2026-12-14T10:00:00.000Z');
    assert.equal(row.rev, 2);

    await ana.sync();
    assert.equal(ana.state.planApprovedAt, '2026-12-14T10:00:00.000Z');
    assert.deepEqual(ana.state.history.map((e) => e.id), ['approved']);
    assert.equal(ana.state.paused, true);
    assert.equal(server.rows.get(UID)?.state.paused, true);
  });

  test('the owner saving at the same moment: the change is made again on their newer copy', async () => {
    const server = new FakeServer();
    server.write(owner());
    server.beforeNextPush = () => server.write(owner({ drafts: [draft('d1')] }));
    const row = await changeRemote(server, UID, approve);
    assert.equal(row.state.planApprovedAt, '2026-12-14T10:00:00.000Z');
    assert.deepEqual(row.state.drafts.map((d) => d.id), ['d1']);
    assert.equal(server.pushes, 2);
  });

  test('nothing changed: nothing is sent', async () => {
    const server = new FakeServer();
    server.write(owner());
    await changeRemote(server, UID, (s) => s);
    assert.equal(server.pushes, 0);
  });

  test('no saved portal, or one from a newer version: stops without writing', async () => {
    const server = new FakeServer();
    await assert.rejects(changeRemote(server, UID, approve));
    server.rows.set(UID, { state: { ...owner(), version: 2 } as unknown as PortalState, rev: 1 });
    await assert.rejects(changeRemote(server, UID, approve));
    assert.equal(server.pushes, 0);
  });
});

describe('sync queue', () => {
  test('asking during a sync queues one more, not one per ask', async () => {
    let runs = 0;
    let release!: () => void;
    const run = createSyncQueue(async () => {
      runs++;
      if (runs === 1) await new Promise<void>((done) => { release = done; });
      return 'synced';
    });
    const first = run();
    const second = run();
    const third = run();
    assert.equal(second, third);
    release();
    await Promise.all([first, second, third]);
    assert.equal(runs, 2);
  });
});
