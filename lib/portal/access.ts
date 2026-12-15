// Who sees what in the portal. Jack's chat, lead search, voice quotes and sign-ins are still scripted, so they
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

// Jack's own screens: scripted, so sample only.
const JACK_ONLY = [/^\/portal\/chat/, /^\/portal\/sweep/, /^\/portal\/permissions/, /^\/portal\/desk\/(leads|quotes|regulars|reviews|posts|money)(\/|$)/];
const APPROVED_ONLY = [/^\/portal\/connect/];

export function canOpen(path: string, state: PortalState): boolean {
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
  if (state.demo || !state.connections?.some((c) => c.status === 'connected' && !c.byKeani)) return state;
  return {
    ...state,
    connections: state.connections.map((c): Connection => (c.status === 'connected' && !c.byKeani ? { account: c.account, status: 'todo', scopes: [] } : c)),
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

/** Keani's side: a message from the owner's Help sheet is answered. */
export const markTicketHandled = (state: PortalState, id: string): PortalState => ({
  ...state,
  support: state.support.map((t) => (t.id === id ? { ...t, status: 'handled' } : t)),
});
