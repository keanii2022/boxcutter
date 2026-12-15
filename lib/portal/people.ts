// A real owner's kept people, grouped by what their mail showed. Pure, so node:test can load it.
import type { Customer } from './types';

export type PeopleGroup = NonNullable<Customer['mailSeen']>['kind'];
export const PEOPLE_GROUPS: readonly PeopleGroup[] = ['quote', 'regular', 'customer'];

/** Kept people only, newest mail first. Someone kept without mail details counts as a past customer. */
export function groupKept(customers: readonly Customer[]): Record<PeopleGroup, Customer[]> {
  const groups: Record<PeopleGroup, Customer[]> = { quote: [], regular: [], customer: [] };
  for (const c of customers) if (c.kept === true) groups[c.mailSeen?.kind ?? 'customer'].push(c);
  const lastAt = (c: Customer) => (c.mailSeen ? Date.parse(c.mailSeen.lastAt) : 0);
  for (const g of PEOPLE_GROUPS) groups[g].sort((a, b) => lastAt(b) - lastAt(a));
  return groups;
}

export interface Removed { person: Customer; index: number }

export function removePerson(customers: readonly Customer[], id: string): { customers: Customer[]; removed: Removed | null } {
  const index = customers.findIndex((c) => c.id === id);
  if (index === -1) return { customers: [...customers], removed: null };
  return { customers: customers.filter((c) => c.id !== id), removed: { person: customers[index], index } };
}

/** Undo: puts them back where they were, unless they came back another way (a new sweep) in the meantime. */
export function restorePerson(customers: readonly Customer[], { person, index }: Removed): Customer[] {
  if (customers.some((c) => c.id === person.id)) return [...customers];
  const out = [...customers];
  out.splice(Math.min(index, out.length), 0, person);
  return out;
}
