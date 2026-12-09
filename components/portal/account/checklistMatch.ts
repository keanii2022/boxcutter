// Keani's checklist tasks are free text, so screens tick them by matching the title.
import type { AccountInfo } from '@/lib/portal/catalog';
import type { ChecklistTask, PortalState } from '@/lib/portal/types';

export const isMorningTask = (t: ChecklistTask) => /morning/i.test(t.title);
export const isConnectTask = (account: AccountInfo) => (t: ChecklistTask) =>
  t.title.toLowerCase() === `connect ${account.label.toLowerCase()}`;

export function tickChecklist(s: PortalState, matches: (t: ChecklistTask) => boolean): PortalState {
  if (!s.checklist.some((t) => !t.done && matches(t))) return s;
  return { ...s, checklist: s.checklist.map((t) => (!t.done && matches(t) ? { ...t, done: true } : t)) };
}
