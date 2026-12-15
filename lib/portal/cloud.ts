'use client';

// Wires lib/portal/sync.ts to Supabase and the browser: saves a moment after each change, pulls when the
// app comes back to the front or back online, and flushes when the app goes to the background.
import { realSignIn, supabase } from './auth';
import { createSyncQueue, syncOnce, type Remote, type SyncMeta } from './sync';
import type { PortalState } from './types';

const META_KEY = 'bc-portal-sync-v1';
export const TABLE = 'portal_state';
const SAVE_AFTER_MS = 1500;
const RETRY_AFTER_MS = 20_000;

// The table isn't there until supabase/migrations/20261214000000_portal_state.sql is run: stop quietly
// for this visit instead of retrying every 20 seconds.
const MISSING_TABLE = new Set(['PGRST205', '42P01']);
class MissingTable extends Error {}

const fail = (error: { code?: string; message: string }) =>
  MISSING_TABLE.has(error.code ?? '') ? new MissingTable(error.message) : new Error(error.message);

export const remote: Remote = {
  async pull(userId) {
    const { data, error } = await supabase().from(TABLE).select('state, rev').eq('user_id', userId).maybeSingle();
    if (error) throw fail(error);
    return data ? { state: data.state as PortalState, rev: Number(data.rev) } : null;
  },
  async push(userId, state, baseRev) {
    if (baseRev === null) {
      const { data, error } = await supabase().from(TABLE).insert({ user_id: userId, state }).select('rev').single();
      // Another phone made the row first.
      if (error?.code === '23505') return { ok: false };
      if (error) throw fail(error);
      return { ok: true, rev: Number(data.rev) };
    }
    const { data, error } = await supabase().from(TABLE)
      .update({ state, rev: baseRev + 1 })
      .eq('user_id', userId)
      .eq('rev', baseRev)
      .select('rev')
      .maybeSingle();
    if (error) throw fail(error);
    // No row matched: another phone saved since this one last pulled.
    return data ? { ok: true, rev: Number(data.rev) } : { ok: false };
  },
};

async function session() {
  const { data } = await supabase().auth.getSession();
  const user = data.session?.user;
  return user ? { id: user.id, email: user.email ?? '' } : null;
}

function loadMeta(): SyncMeta | null {
  try {
    const raw = localStorage.getItem(META_KEY);
    return raw ? (JSON.parse(raw) as SyncMeta) : null;
  } catch {
    return null;
  }
}
function saveMeta(meta: SyncMeta) {
  try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch {}
}

export interface Cloud {
  /** A local change happened: save it shortly. */
  changed: () => void;
  /** Sync now and wait for it, but never longer than timeoutMs (a slow network mustn't hang sign-in). */
  syncNow: (timeoutMs?: number) => Promise<void>;
  /** Starts the listeners; returns the cleanup. */
  start: () => () => void;
}

export function connectCloud(store: { getSnapshot: () => PortalState; replace: (state: PortalState) => void }): Cloud {
  let off = !realSignIn;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let starts = 0;

  const run = createSyncQueue(async () => {
    if (off) return 'skipped';
    try {
      return await syncOnce({ remote, session, getState: store.getSnapshot, setState: store.replace, loadMeta, saveMeta });
    } catch (error) {
      if (error instanceof MissingTable) {
        off = true;
        console.warn('Portal sync is off: run supabase/migrations/20261214000000_portal_state.sql in Supabase.');
        return 'stopped';
      }
      schedule(RETRY_AFTER_MS);
      throw error;
    }
  });
  const runQuietly = () => { void run().catch(() => {}); };
  function schedule(ms: number) {
    clearTimeout(timer);
    timer = setTimeout(() => { timer = undefined; runQuietly(); }, ms);
  }

  return {
    changed: () => { if (!off) schedule(SAVE_AFTER_MS); },
    syncNow: async (timeoutMs = 5000) => {
      if (off) return;
      clearTimeout(timer);
      timer = undefined;
      let giveUp: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([run().catch(() => {}), new Promise((done) => { giveUp = setTimeout(done, timeoutMs); })]);
      clearTimeout(giveUp);
    },
    start: () => {
      if (off) return () => {};
      // Two providers on one page share the listeners.
      if (starts++ > 0) return () => { starts--; };
      const onVisible = () => {
        // Going to the background: send a waiting save now, iOS may freeze the page any second.
        if (document.visibilityState === 'hidden') { if (timer) { clearTimeout(timer); timer = undefined; runQuietly(); } return; }
        runQuietly();
      };
      document.addEventListener('visibilitychange', onVisible);
      window.addEventListener('online', runQuietly);
      const { data } = supabase().auth.onAuthStateChange((event) => {
        // Deferred: supabase-js holds a lock during this callback, and the sync asks it for the session.
        if (event === 'SIGNED_IN') setTimeout(runQuietly, 0);
      });
      runQuietly();
      return () => {
        starts--;
        document.removeEventListener('visibilitychange', onVisible);
        window.removeEventListener('online', runQuietly);
        data.subscription.unsubscribe();
      };
    },
  };
}
