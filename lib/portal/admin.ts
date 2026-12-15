// Keani's side of the portal: approve a plan, hand the client tasks, take a freedom request from review to live.
// Pure functions over PortalState so node:test can load them; anything that needs lang.ts is passed in.
import type { Txt } from './lang';
import type { AccountId, ChecklistTask, Connection, FreedomRequest, PortalState } from './types';

/** Where a change happened and when, handed in so the functions stay pure. */
export interface Stamp {
  id: () => string;
  at: string;
}

/** Never for a normal client: the sample business, or `?admin` while running locally. */
export function canOpenAdmin({ demo, production, adminParam }: { demo: boolean; production: boolean; adminParam: boolean }): boolean {
  return demo || (!production && adminParam);
}

/** The sample business counts as approved; saves from before the flag existed are not, so they wait for Keani. */
export const isPlanApproved = (state: PortalState): boolean => Boolean(state.planApprovedAt) || Boolean(state.demo);

export const awaitsPlanReview = (state: PortalState): boolean => state.onboarding.done && !isPlanApproved(state);

export function approvePlan(state: PortalState, stamp: Stamp): PortalState {
  if (isPlanApproved(state)) return state;
  return {
    ...state,
    planApprovedAt: stamp.at,
    history: [{ id: stamp.id(), at: stamp.at, who: 'Keani', text: { en: 'Approved your plan', es: 'Aprobó tu plan' } }, ...state.history],
    activity: [{ id: stamp.id(), at: stamp.at, kind: 'system', text: { en: 'Keani approved your plan. Next: connecting your accounts together.', es: 'Keani aprobó tu plan. Sigue: conectar tus cuentas juntos.' } }, ...state.activity],
  };
}

export function addTask(state: PortalState, task: { title: string; detail: string; href?: string }, stamp: Stamp): PortalState {
  const title = task.title.trim();
  if (!title) return state;
  const added: ChecklistTask = { id: stamp.id(), title, detail: task.detail.trim(), from: 'Keani', done: false, ...(task.href ? { href: task.href } : {}) };
  return { ...state, checklist: [...state.checklist, added] };
}

export const removeTask = (state: PortalState, id: string): PortalState => ({ ...state, checklist: state.checklist.filter((t) => t.id !== id) });

export const pendingRequests = (state: PortalState): FreedomRequest[] => state.requests.filter((r) => r.status !== 'live');

/**
 * Review → testing → live. Going live turns the freedom on, logs it as Keani's in the history both sides
 * see, and puts a line on the client's feed (the stand-in until push notifications exist).
 * `label` is the freedom's name in both languages; the caller looks it up so this file stays free of lang.ts.
 */
export function advanceRequest(state: PortalState, requestId: string, label: { en: string; es: string }, stamp: Stamp): PortalState {
  const request = state.requests.find((r) => r.id === requestId);
  if (!request || request.status === 'live') return state;
  const next: FreedomRequest['status'] = request.status === 'review' ? 'testing' : 'live';
  const requests = state.requests.map((r) => (r.id === requestId ? { ...r, status: next } : r));
  const line: Txt = next === 'testing'
    ? { en: `Started testing: ${label.en}`, es: `Empezó a probar: ${label.es}` }
    : { en: `Turned on: ${label.en}`, es: `Activó: ${label.es}` };
  const history = [{ id: stamp.id(), at: stamp.at, who: 'Keani' as const, text: line }, ...state.history];
  if (next === 'testing') return { ...state, requests, history };
  return {
    ...state,
    requests,
    history,
    freedoms: state.freedoms.map((f) => (f.id === request.freedomId ? { ...f, on: true } : f)),
    activity: [{ id: stamp.id(), at: stamp.at, kind: 'system', text: { en: `${label.en} is on. Keani tested it first.`, es: `${label.es}: activo. Keani lo probó primero.` } }, ...state.activity],
  };
}

/** Every account the client picked or touched, with where it stands. */
export function accountStatuses(state: PortalState): { account: AccountId; status: Connection['status']; at?: string; requestedAt?: string }[] {
  const seen = new Map<AccountId, { account: AccountId; status: Connection['status']; at?: string; requestedAt?: string }>();
  for (const c of state.connections) seen.set(c.account, { account: c.account, status: c.status, at: c.at, ...(c.requestedAt ? { requestedAt: c.requestedAt } : {}) });
  for (const id of state.onboarding.accounts) if (!seen.has(id)) seen.set(id, { account: id, status: 'todo' });
  return [...seen.values()];
}
