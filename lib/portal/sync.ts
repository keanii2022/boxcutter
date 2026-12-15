// Keeps a signed-in owner's portal in Supabase so it follows them to a new phone, a cleared browser, or
// from Safari to the home-screen app. The phone's localStorage copy stays as the offline cache.
// Pure merge rules and an injectable engine, so node:test can drive it with a fake server.
import type { PortalState } from './types';

/** Never leaves the phone: signing out on one phone shouldn't sign out the others. */
const DEVICE_ONLY = ['signedOut'] as const;

/** Counters that hand out numbers: the higher one wins, so two phones never reuse a quote number. */
const HIGHER_WINS = new Set(['quoteCounter']);

/** The sample business (?demo, the sample desk) and other people's saves never reach the server. */
export function canSync(state: PortalState, sessionEmail: string | null | undefined): boolean {
  if (!state.user || state.demo || state.signedOut || !sessionEmail) return false;
  return state.user.email.trim().toLowerCase() === sessionEmail.trim().toLowerCase();
}

export function forServer(state: PortalState): PortalState {
  const copy: Record<string, unknown> = { ...state };
  for (const key of DEVICE_ONLY) delete copy[key];
  return copy as unknown as PortalState;
}

type Plain = Record<string, unknown>;
const isPlain = (v: unknown): v is Plain => typeof v === 'object' && v !== null && !Array.isArray(v);
const absent = (v: unknown) => v === undefined || v === null;

/** Deep equality that ignores key order (Postgres jsonb reorders keys) and treats a missing key as undefined. */
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, i) => same(item, b[i]));
  }
  if (isPlain(a) && isPlain(b)) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of keys) if (!same(a[k], b[k])) return false;
    return true;
  }
  return false;
}

/** Lists of records (drafts, quotes, leads, history) merge item by item instead of one phone's list winning. */
function keyOf(item: unknown): string | null {
  if (!isPlain(item)) return null;
  if (typeof item.id === 'string') return `id:${item.id}`;
  if (typeof item.account === 'string') return `account:${item.account}`;
  return null;
}
const isKeyedList = (v: unknown): v is unknown[] => Array.isArray(v) && v.every((item) => keyOf(item) !== null);

function byKey(list: unknown[]): Map<string, unknown> {
  return new Map(list.map((item) => [keyOf(item)!, item]));
}

/** Two phones both edited one record: a record that carries updatedAt (quotes) keeps the newer edit whole. */
function mergeItem(base: unknown, local: unknown, server: unknown): unknown {
  if (isPlain(local) && isPlain(server) && typeof local.updatedAt === 'string' && typeof server.updatedAt === 'string'
    && !same(base, local) && !same(base, server)) {
    return server.updatedAt > local.updatedAt ? server : local;
  }
  return merge3(base, local, server);
}

type Combine = (base: unknown, local: unknown, server: unknown) => unknown;

function mergeLists(base: unknown[] | undefined, local: unknown[], server: unknown[], combine: Combine): unknown[] {
  const baseBy = byKey(base ?? []);
  const localBy = byKey(local);
  const serverBy = byKey(server);
  const out: unknown[] = [];
  const placed = new Set<string>();

  for (const item of local) {
    const key = keyOf(item)!;
    if (placed.has(key)) continue;
    let kept: unknown;
    if (serverBy.has(key)) kept = combine(baseBy.get(key), item, serverBy.get(key));
    // The other phone deleted it. An edit here beats that delete, so nothing anyone typed is lost.
    else if (baseBy.has(key)) kept = same(baseBy.get(key), item) ? undefined : item;
    else kept = item;
    if (kept !== undefined) { out.push(kept); placed.add(key); }
  }

  // Records only the server has go in next to their neighbour there, so newest-first lists stay newest-first.
  let after: string | null = null;
  for (const item of server) {
    const key = keyOf(item)!;
    if (localBy.has(key) || placed.has(key)) { if (placed.has(key)) after = key; continue; }
    const deletedHere = baseBy.has(key) && same(baseBy.get(key), item);
    if (deletedHere) continue;
    const at = after === null ? 0 : out.findIndex((x) => keyOf(x) === after) + 1;
    out.splice(at, 0, item);
    placed.add(key);
    after = key;
  }
  return out;
}

/**
 * Three-way merge: base is what both sides last agreed on. A change on one side wins over no change;
 * when both phones changed the same setting, this phone's change wins, since it's the one being saved now.
 */
export function merge3(base: unknown, local: unknown, server: unknown, key?: string): unknown {
  if (same(local, server)) return local;
  if (key && HIGHER_WINS.has(key) && typeof local === 'number' && typeof server === 'number') return Math.max(local, server);
  if (same(base, local)) return server;
  if (same(base, server)) return local;
  if (isKeyedList(local) && isKeyedList(server) && (base === undefined || isKeyedList(base))) {
    return mergeLists(base as unknown[] | undefined, local, server, mergeItem);
  }
  if (isPlain(local) && isPlain(server)) {
    const b = isPlain(base) ? base : {};
    const out: Plain = {};
    for (const k of new Set([...Object.keys(local), ...Object.keys(server)])) {
      const merged = merge3(b[k], local[k], server[k], k);
      if (merged !== undefined) out[k] = merged;
    }
    return out;
  }
  return local;
}

/**
 * First sync on a phone (new phone, cleared browser, the other app): nothing agreed yet, so the server wins,
 * except where it has nothing, and lists are joined so free-tool quotes carried in at sign-up aren't lost.
 */
export function mergeFirst(local: unknown, server: unknown, key?: string): unknown {
  if (absent(server)) return local;
  if (absent(local)) return server;
  if (key && HIGHER_WINS.has(key) && typeof local === 'number' && typeof server === 'number') return Math.max(local, server);
  if (isKeyedList(local) && isKeyedList(server)) return mergeLists(undefined, local, server, (_, l, s) => mergeFirst(l, s));
  if (isPlain(local) && isPlain(server)) {
    const out: Plain = {};
    for (const k of new Set([...Object.keys(local), ...Object.keys(server)])) {
      const merged = mergeFirst(local[k], server[k], k);
      if (merged !== undefined) out[k] = merged;
    }
    return out;
  }
  return server;
}

/** The merged state, keeping this phone's device-only fields. */
export function mergeStates(base: PortalState | null, local: PortalState, server: PortalState): PortalState {
  const mine = forServer(local);
  const merged = (base ? merge3(forServer(base), mine, server) : mergeFirst(mine, server)) as PortalState;
  const out: Record<string, unknown> = { ...merged };
  for (const key of DEVICE_ONLY) if (local[key] !== undefined) out[key] = local[key];
  return out as unknown as PortalState;
}

// ---- The engine ---------------------------------------------------------------------------------

export interface Row { state: PortalState; rev: number }
export type PushResult = { ok: true; rev: number } | { ok: false };

export interface Remote {
  pull(userId: string): Promise<Row | null>;
  /** baseRev null means "no row yet": insert. Otherwise save only if the row is still at baseRev. */
  push(userId: string, state: PortalState, baseRev: number | null): Promise<PushResult>;
}

/** What this phone last agreed on with the server, per signed-in owner. */
export interface SyncMeta {
  userId: string;
  rev: number | null;
  base: PortalState | null;
}

export interface SyncDeps {
  remote: Remote;
  session: () => Promise<{ id: string; email: string } | null>;
  getState: () => PortalState;
  /** Puts the merged state in the store without counting it as a new local change. */
  setState: (state: PortalState) => void;
  loadMeta: () => SyncMeta | null;
  saveMeta: (meta: SyncMeta) => void;
}

export type SyncOutcome = 'skipped' | 'synced' | 'stopped';

const MAX_TRIES = 4;

/**
 * One sync: pull, merge, push if this phone has something the server doesn't. A push that loses the race
 * to another phone pulls again and retries. Network errors throw, and the caller retries later; the local
 * copy is untouched either way.
 */
export async function syncOnce(deps: SyncDeps): Promise<SyncOutcome> {
  const who = await deps.session();
  if (!who || !canSync(deps.getState(), who.email)) return 'skipped';
  let meta = deps.loadMeta();
  if (meta?.userId !== who.id) meta = { userId: who.id, rev: null, base: null };

  for (let tries = 0; tries < MAX_TRIES; tries++) {
    const row = await deps.remote.pull(who.id);
    let local = deps.getState();
    if (!canSync(local, who.email)) return 'skipped';

    let toPush: PortalState;
    if (row) {
      // A newer portal saved this row; leave it alone rather than flatten fields this version doesn't know.
      if (row.state?.version !== 1) return 'stopped';
      const merged = mergeStates(meta.base, local, row.state);
      if (!same(merged, local)) { deps.setState(merged); local = merged; }
      toPush = forServer(merged);
      if (same(toPush, row.state)) {
        meta = { userId: who.id, rev: row.rev, base: row.state };
        deps.saveMeta(meta);
        return 'synced';
      }
    } else {
      toPush = forServer(local);
    }

    const result = await deps.remote.push(who.id, toPush, row ? row.rev : null);
    if (!result.ok) continue;
    meta = { userId: who.id, rev: result.rev, base: toPush };
    deps.saveMeta(meta);
    // Something changed here while the push was in flight: go round again to send it.
    if (same(forServer(deps.getState()), toPush)) return 'synced';
  }
  return 'synced';
}

/** Runs syncs one at a time; asking while one runs queues exactly one more. */
/**
 * Keani's admin view changes a client's saved portal on the server: pull, change, save on that rev, and
 * after a lost race pull and change again. The client's phone merges it in on its next sync.
 */
export async function changeRemote(remote: Remote, userId: string, change: (state: PortalState) => PortalState): Promise<Row> {
  for (let tries = 0; tries < MAX_TRIES; tries++) {
    const row = await remote.pull(userId);
    if (!row) throw new Error('This owner has no saved portal');
    if (row.state?.version !== 1) throw new Error('Saved by a newer portal');
    const next = change(row.state);
    if (same(next, row.state)) return row;
    const pushed = await remote.push(userId, next, row.rev);
    if (pushed.ok) return { state: next, rev: pushed.rev };
  }
  throw new Error('Kept losing the race to the owner’s phone');
}

export function createSyncQueue(run: () => Promise<SyncOutcome>) {
  let running: Promise<SyncOutcome> | null = null;
  let queued: Promise<SyncOutcome> | null = null;
  const start = (): Promise<SyncOutcome> => {
    running = run().finally(() => { running = null; });
    return running;
  };
  return (): Promise<SyncOutcome> => {
    if (!running) return start();
    queued ??= running.catch(() => undefined).then(() => { queued = null; return start(); });
    return queued;
  };
}
