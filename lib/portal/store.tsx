'use client';

// One small store for the whole portal, kept in localStorage until real accounts exist.
// Screens read with usePortal() and change things with update(); helpers below cover the common moves
// so every screen logs history and activity the same way.
import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { demoState } from './seed';
import { demoDesk } from './desk';
import type { Activity, HistoryEvent, PortalState } from './types';

const STORAGE_KEY = 'bc-portal-v1';

export const newId = () => Math.random().toString(36).slice(2, 10);
export const nowIso = () => new Date().toISOString();

interface PortalApi {
  state: PortalState;
  /** Change state with a pure function; it's saved right away. */
  update: (change: (state: PortalState) => PortalState) => void;
  /** Adds a line to the permission/settings history both sides can see. */
  logHistory: (who: HistoryEvent['who'], text: string) => void;
  /** Adds a line to "What Jack did today". */
  logActivity: (kind: Activity['kind'], text: string) => void;
  setPaused: (paused: boolean) => void;
  resetDemo: () => void;
}

const PortalContext = createContext<PortalApi | null>(null);

function load(): PortalState {
  let loaded = demoState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as PortalState) : null;
    // States saved before the desk existed get the demo desk.
    if (parsed?.version === 1) loaded = { ...parsed, desk: parsed.desk ?? demoDesk() };
  } catch {}
  if (new URLSearchParams(location.search).get('invite') === 'founding-gift') loaded = { ...loaded, invite: 'founding-gift' };
  return loaded;
}

// Module-level so every screen shares one copy; useSyncExternalStore keeps React in step with it.
let current: PortalState | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => listeners.delete(listener); };
const getSnapshot = () => (current ??= load());
// The server has no saved state, so it renders the blank boot frame and the browser fills it in.
const getServerSnapshot = () => null;

function commit(change: (s: PortalState) => PortalState) {
  current = change(getSnapshot());
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(current)); } catch {}
  listeners.forEach((listener) => listener());
}

export function PortalProvider({ children }: { children: ReactNode }) {
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const api = useMemo<PortalApi | null>(() => {
    if (!state) return null;
    return {
      state,
      update: commit,
      logHistory: (who, text) => commit((s) => ({ ...s, history: [{ id: newId(), at: nowIso(), who, text }, ...s.history] })),
      logActivity: (kind, text) => commit((s) => ({ ...s, activity: [{ id: newId(), at: nowIso(), kind, text }, ...s.activity] })),
      setPaused: (paused) =>
        commit((s) => ({
          ...s,
          paused,
          activity: [{ id: newId(), at: nowIso(), kind: 'paused', text: paused ? 'You paused Jack. Nothing goes out until you resume.' : 'You resumed Jack.' }, ...s.activity],
          history: [{ id: newId(), at: nowIso(), who: 'you', text: paused ? 'Paused Jack' : 'Resumed Jack' }, ...s.history],
        })),
      resetDemo: () => commit(() => demoState()),
    };
  }, [state]);

  // A blank first frame instead of a flash of demo data the visitor's saved state would replace.
  if (!api) return <div className="p-boot" aria-hidden="true" />;
  return <PortalContext.Provider value={api}>{children}</PortalContext.Provider>;
}

export function usePortal(): PortalApi {
  const api = useContext(PortalContext);
  if (!api) throw new Error('usePortal must be used inside <PortalProvider>');
  return api;
}
