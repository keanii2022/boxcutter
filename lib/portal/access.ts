// Who sees what in the portal. Lead search, voice quotes and sign-ins are still scripted, so they
// only show on the sample business. A real owner sees their setup, the free tools, what Keani has actually
// done for them, and Jack's real work in each account that is live for them (lib/jackWork).
// Pure, so node:test can load it.
import { isPlanApproved } from './admin.ts';
import type { Connection, PortalState } from './types';

export const jackRuns = (state: PortalState): boolean => Boolean(state.demo);

/** A real owner's Needs you shows once Jack works in at least one of their accounts. */
export const jackWorksFor = (state: PortalState, live: readonly string[]): boolean => !state.demo && live.length > 0;

/** Approved real owners pick the accounts Keani connects with them on the setup call. */
export const canPickAccounts = (state: PortalState): boolean => isPlanApproved(state);

// Accounts Jack really works in (lib/jackWork). Each joins here as its wire goes live.
const LIVE_WIRES: readonly Connection['account'][] = ['gmail'];

// withoutFakeConnections only runs on load and cloud replace, so the gates check the mark is real themselves.
const reallyConnected = (state: PortalState, accounts: readonly Connection['account'][]): boolean =>
  (state.connections ?? []).some((c) => c.status === 'connected' && Boolean(c.signedIn || c.byKeani) && accounts.includes(c.account));

/** Jack's chat: the sample's scripted one, or a real owner's once one of their accounts has a live wire. */
export const jackChats = (state: PortalState): boolean => jackRuns(state) || reallyConnected(state, LIVE_WIRES);

/** The inbox sweep: the sample's scripted one, or a real owner's once their Gmail is connected (the one sweep that's real). */
export const jackSweeps = (state: PortalState): boolean => jackRuns(state) || reallyConnected(state, ['gmail']);

// Jack's own screens: scripted, so sample only.
const JACK_ONLY = [/^\/portal\/permissions/, /^\/portal\/desk\/(leads|quotes|reviews|posts|money)(\/|$)/];
const APPROVED_ONLY = [/^\/portal\/connect(\/|$)/];

export function canOpen(path: string, state: PortalState): boolean {
  if (/^\/portal\/chat/.test(path)) return jackChats(state);
  if (/^\/portal\/sweep/.test(path)) return jackSweeps(state);
  // The sample's scripted Regulars, or a real owner's plain list of the people their sweep kept.
  if (/^\/portal\/desk\/regulars(\/|$)/.test(path)) return jackSweeps(state);
  if (JACK_ONLY.some((re) => re.test(path))) return jackRuns(state);
  if (APPROVED_ONLY.some((re) => re.test(path))) return canPickAccounts(state);
  return true;
}

/**
 * Before this, a button marked any account "connected" without signing in anywhere. Only Keani can mark one
 * connected now (from the admin view, after doing it with the owner), so a real owner's older "connected"
 * marks that Keani didn't set go back to to-do. The sample business keeps its made-up ones.
 */
export function withoutFakeConnections(state: PortalState): PortalState {
  const fake = (c: Connection) => c.status === 'connected' && !c.byKeani && !c.signedIn;
  if (state.demo || !state.connections?.some(fake)) return state;
  return {
    ...state,
    connections: state.connections.map((c): Connection => (fake(c) ? { account: c.account, status: 'todo', scopes: [] } : c)),
  };
}

export function requestConnection(state: PortalState, account: Connection['account'], at: string): PortalState {
  return { ...state, connections: state.connections.map((c) => (c.account === account && c.status !== 'connected' ? { ...c, status: 'todo', requestedAt: at } : c)) };
}

/** Keani's side: marks an account connected after setting it up with the owner, or takes the mark back. */
export function keaniSetConnected(state: PortalState, account: Connection['account'], connected: boolean, scopes: string[], at: string): PortalState {
  const next: Connection = connected ? { account, status: 'connected', scopes, at, byKeani: true } : { account, status: 'todo', scopes: [] };
  const has = state.connections.some((c) => c.account === account);
  return { ...state, connections: has ? state.connections.map((c) => (c.account === account ? next : c)) : [...state.connections, next] };
}

/**
 * Matches the portal's card to what the server knows about an account the owner signs in to themself.
 * Connected on the server = connected here; gone from the server = a self sign-in mark goes back to to-do.
 * A mark Keani set by hand stays: he may have connected it another way.
 */
export function syncSignedIn(state: PortalState, account: Connection['account'], connected: boolean, scopes: string[], at: string): PortalState {
  const rows = state.connections.filter((c) => c.account === account);
  const live = rows.find((c) => c.status === 'connected' && (c.signedIn || c.byKeani));
  if (connected) {
    if (live && rows.length === 1) return state;
    return withOneRow(state, account, live ?? { account, status: 'connected', scopes, at, signedIn: true });
  }
  if (!rows.some((c) => c.signedIn)) return state;
  const keanis = rows.find((c) => c.status === 'connected' && c.byKeani && !c.signedIn);
  return withOneRow(state, account, keanis ?? { account, status: 'todo', scopes: [] });
}

/** Puts `next` where the account's first row was and drops any duplicate rows for it. */
function withOneRow(state: PortalState, account: Connection['account'], next: Connection): PortalState {
  const first = state.connections.findIndex((c) => c.account === account);
  if (first === -1) return { ...state, connections: [...state.connections, next] };
  return { ...state, connections: state.connections.flatMap((c, i) => (c.account !== account ? [c] : i === first ? [next] : [])) };
}

/** Keani's side: a message from the owner's Help sheet is answered. */
export const markTicketHandled = (state: PortalState, id: string): PortalState => ({
  ...state,
  support: state.support.map((t) => (t.id === id ? { ...t, status: 'handled' } : t)),
});
