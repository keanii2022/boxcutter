// The free tools also live at /tools for anyone, no sign-up. They save under their own key so a visitor's
// quotes and cards never mix with a portal account, and they're carried over the moment that visitor signs up.
import { freshClient } from '../seed';
import type { PortalState } from '../types';

export const TOOLS_KEY = 'bc-tools-v1';

export function blankToolsState(): PortalState {
  return freshClient('');
}

/** Moves a /tools visitor's saved work and name into their brand-new portal account. */
export function carryToolsInto(state: PortalState): PortalState {
  let saved: PortalState | null = null;
  try {
    const raw = localStorage.getItem(TOOLS_KEY);
    saved = raw ? (JSON.parse(raw) as PortalState) : null;
  } catch {}
  if (!saved || saved.version !== 1) return state;
  const them = saved.user;
  const user = state.user && them
    ? {
        ...state.user,
        firstName: state.user.firstName || them.firstName,
        business: state.user.business || them.business,
        kind: state.user.kind ?? them.kind,
        trade: state.user.trade ?? them.trade,
      }
    : state.user;
  return { ...state, user, freeTools: { ...saved.freeTools, ...state.freeTools } };
}

/** True once the visitor has made anything worth carrying over. */
export function hasToolWork(state: PortalState): boolean {
  const t = state.freeTools;
  return Boolean(t && ((t.quotes?.length ?? 0) > 0 || t.reviewCard || t.idea));
}
