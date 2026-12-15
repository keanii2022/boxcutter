'use client';

// One small store for the whole portal, kept in localStorage. A signed-in owner's copy also syncs to
// Supabase (lib/portal/cloud.ts), so localStorage is the offline cache; the sample business stays local.
// Screens read with usePortal() and change things with update(); helpers below cover the common moves
// so every screen logs history and activity the same way.
import { createContext, useContext, useEffect, useMemo, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { DEMO_EMAIL, demoState, signedOutState } from './seed';
import { both, useLang, type Txt } from './lang';
import { demoDesk } from './desk';
import { connectCloud, type Cloud } from './cloud';
import { withoutFakeConnections } from './access';
import type { Activity, HistoryEvent, PortalState } from './types';

const STORAGE_KEY = 'bc-portal-v1';

export const newId = () => Math.random().toString(36).slice(2, 10);
export const nowIso = () => new Date().toISOString();

interface PortalApi {
  state: PortalState;
  /** Change state with a pure function; it's saved right away. */
  update: (change: (state: PortalState) => PortalState) => void;
  /** Adds a line to the permission/settings history both sides can see. */
  logHistory: (who: HistoryEvent['who'], text: Txt) => void;
  /** Adds a line to "What Jack did today". */
  logActivity: (kind: Activity['kind'], text: Txt) => void;
  setPaused: (paused: boolean) => void;
  resetDemo: () => void;
  /** Saves to and pulls from the server now (if signed in) and returns the up-to-date state. */
  syncNow: () => Promise<PortalState>;
}

const PortalContext = createContext<PortalApi | null>(null);

function load(key: string, seed: () => PortalState): PortalState {
  let loaded = seed();
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? (JSON.parse(raw) as PortalState) : null;
    // Phones that opened the portal before sign-in was required were handed the sample business without
    // asking for it; those saves carry no demo mark, so they start over signed out.
    const unaskedSample = parsed?.user?.email === DEMO_EMAIL && !parsed.demo;
    // States saved before the desk existed get the demo desk.
    if (parsed?.version === 1 && !unaskedSample) loaded = withoutFakeConnections({ ...parsed, desk: parsed.desk ?? demoDesk() });
  } catch {}
  if (new URLSearchParams(location.search).get('invite') === 'founding-gift') loaded = { ...loaded, invite: 'founding-gift' };
  return loaded;
}

interface Store {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => PortalState;
  commit: (change: (s: PortalState) => PortalState) => void;
  seed: () => PortalState;
  /** Only the portal's own key syncs; the public /tools save never leaves the browser. */
  cloud: Cloud | null;
}

// One store per storage key, module-level so every screen under a provider shares one copy, and the portal
// and the public tools never read each other's saves. useSyncExternalStore keeps React in step with it.
const stores = new Map<string, Store>();
function storeFor(key: string, seed: () => PortalState): Store {
  let store = stores.get(key);
  if (store) return store;
  let current: PortalState | null = null;
  const listeners = new Set<() => void>();
  const getSnapshot = () => (current ??= load(key, seed));
  const replace = (next: PortalState) => {
    current = next;
    try { localStorage.setItem(key, JSON.stringify(current)); } catch {}
    listeners.forEach((listener) => listener());
  };
  const cloud = key === STORAGE_KEY ? connectCloud({ getSnapshot, replace: (next) => replace(withoutFakeConnections(next)) }) : null;
  store = {
    seed,
    getSnapshot,
    cloud,
    subscribe: (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
    commit: (change) => {
      replace(change(getSnapshot()));
      cloud?.changed();
    },
  };
  stores.set(key, store);
  return store;
}
// The server has no saved state, so it renders the blank boot frame and the browser fills it in.
const getServerSnapshot = () => null;

function apiFor(state: PortalState, commit: PortalApi['update'], syncNow: PortalApi['syncNow']): PortalApi {
  return {
    state,
    update: commit,
    logHistory: (who, text) => commit((s) => ({ ...s, history: [{ id: newId(), at: nowIso(), who, text }, ...s.history] })),
    logActivity: (kind, text) => commit((s) => ({ ...s, activity: [{ id: newId(), at: nowIso(), kind, text }, ...s.activity] })),
    setPaused: (paused) =>
      commit((s) => ({
        ...s,
        paused,
        activity: [{ id: newId(), at: nowIso(), kind: 'paused', text: paused ? both('You paused Jack. Nothing goes out until you resume.', 'Pausaste a Jack. No sale nada hasta que lo reanudes.') : both('You resumed Jack.', 'Reanudaste a Jack.') }, ...s.activity],
        history: [{ id: newId(), at: nowIso(), who: 'you', text: paused ? both('Paused Jack', 'Pausó a Jack') : both('Resumed Jack', 'Reanudó a Jack') }, ...s.history],
      })),
    resetDemo: () => commit((s) => ({ ...demoState(), planRequest: s.planRequest })),
    syncNow,
  };
}

/** Another owner's saved portal under the usual screens (Keani's admin view); `update` decides where changes go. */
export function PortalScope({ state, update, children }: { state: PortalState; update: PortalApi['update']; children: ReactNode }) {
  const api = useMemo(() => apiFor(state, update, async () => state), [state, update]);
  return <PortalContext.Provider value={api}>{children}</PortalContext.Provider>;
}

export function PortalProvider({ children, storageKey = STORAGE_KEY, seed = signedOutState }: {
  children: ReactNode;
  storageKey?: string;
  seed?: () => PortalState;
}) {
  const { subscribe, getSnapshot, commit, cloud } = storeFor(storageKey, seed);
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const { lang } = useLang();
  const seededLang = useRef(lang);

  useEffect(() => cloud?.start(), [cloud]);

  // The sample business is written in both languages: switching language reseeds it so every customer
  // message and draft reads in the new one. A real owner's own data stays as they wrote it.
  useEffect(() => {
    if (seededLang.current === lang) return;
    seededLang.current = lang;
    if (getSnapshot().user?.email === DEMO_EMAIL) commit((s) => ({ ...demoState(), planRequest: s.planRequest }));
  }, [lang, getSnapshot, commit]);

  const api = useMemo<PortalApi | null>(() => {
    if (!state) return null;
    return apiFor(state, commit, async () => {
      await cloud?.syncNow();
      return getSnapshot();
    });
  }, [state, commit, cloud, getSnapshot]);

  // A blank first frame instead of a flash of demo data the visitor's saved state would replace.
  if (!api) return <div className="p-boot" aria-hidden="true" />;
  return <PortalContext.Provider value={api}>{children}</PortalContext.Provider>;
}

export function usePortal(): PortalApi {
  const api = useContext(PortalContext);
  if (!api) throw new Error('usePortal must be used inside <PortalProvider>');
  return api;
}
