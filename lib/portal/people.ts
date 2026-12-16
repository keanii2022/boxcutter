// A real owner's kept people, grouped by what their mail showed. Pure, so node:test can load it.
import type { Customer } from './types';

export type PeopleGroup = NonNullable<Customer['mailSeen']>['kind'];
export const PEOPLE_GROUPS: readonly PeopleGroup[] = ['quote', 'regular', 'customer'];

/** When their last email came, or 0 for no mail details or a date that doesn't parse. */
export function lastMailAt(c: Customer): number {
  const at = c.mailSeen ? Date.parse(c.mailSeen.lastAt) : 0;
  return Number.isFinite(at) ? at : 0;
}

/** Kept people only, newest mail first. Someone kept without mail details, or of a kind this build doesn't know, counts as a past customer. */
export function groupKept(customers: readonly Customer[]): Record<PeopleGroup, Customer[]> {
  const groups: Record<PeopleGroup, Customer[]> = { quote: [], regular: [], customer: [] };
  for (const c of customers) if (c.kept === true) (groups[c.mailSeen?.kind ?? 'customer'] ?? groups.customer).push(c);
  for (const g of PEOPLE_GROUPS) groups[g].sort((a, b) => lastMailAt(b) - lastMailAt(a));
  return groups;
}

/** `order` is everyone's ids at the moment of removal, so undo can find their spot again. */
export interface Removed { person: Customer; order: string[] }

export function removePerson(customers: readonly Customer[], id: string): { customers: Customer[]; removed: Removed | null } {
  const index = customers.findIndex((c) => c.id === id);
  if (index === -1) return { customers: [...customers], removed: null };
  return { customers: customers.filter((c) => c.id !== id), removed: { person: customers[index], order: customers.map((c) => c.id) } };
}

/**
 * Undo: puts them back where they were, unless they came back another way (a new sweep) in the meantime.
 * `others` are the other removals made on the same screen, so undoing in any order rebuilds the original order.
 */
export function restorePerson(customers: readonly Customer[], removed: Removed, others: readonly Removed[] = []): Customer[] {
  const { person } = removed;
  if (customers.some((c) => c.id === person.id)) return [...customers];
  const comesBefore = (id: string) => {
    const known = [removed, ...others].find((r) => r.order.includes(id) && r.order.includes(person.id));
    // Nobody saw them side by side: they came back after this removal (an earlier undo or a new sweep), so they stay ahead.
    return known ? known.order.indexOf(id) < known.order.indexOf(person.id) : true;
  };
  const at = customers.findIndex((c) => !comesBefore(c.id));
  const out = [...customers];
  out.splice(at === -1 ? out.length : at, 0, person);
  return out;
}

/** What a sweep keep is about to change: the desk row as it was, or null when the keep adds someone new. */
export interface KeepUndo { id: string; before: Customer | null }

export function beforeKeep(customers: readonly Customer[], person: { id: string; email: string }): KeepUndo {
  const row = customers.find((c) => c.email?.toLowerCase() === person.email.toLowerCase());
  return row ? { id: row.id, before: row } : { id: person.id, before: null };
}

/** Undoing a keep puts the desk back exactly: a new person comes off, someone already there gets their old row back. */
export function undoKeep(customers: readonly Customer[], { id, before }: KeepUndo): Customer[] {
  return before ? customers.map((c) => (c.id === id ? before : c)) : customers.filter((c) => c.id !== id);
}

// Plain address only: no ?, &, % or line breaks that could slip a bcc or subject into the mail app.
const PLAIN_ADDRESS = /^([A-Za-z0-9.!#$'*+/=^_`{|}~-]+)@([A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+)$/;

/** A mailto link for one plain email address, or null when it isn't one. */
export function mailtoHref(email: string | undefined): string | null {
  const match = PLAIN_ADDRESS.exec(email?.trim() ?? '');
  return match ? `mailto:${encodeURIComponent(match[1])}@${match[2]}` : null;
}
