import { localeOf } from '@/lib/portal/lang';

/** The founding gift covers one year from the day the plan started. */
export function freeUntil(since: string) {
  const d = new Date(since);
  d.setFullYear(d.getFullYear() + 1);
  return d;
}

export function addMonths(since: string, months: number) {
  const d = new Date(since);
  d.setMonth(d.getMonth() + months);
  return d;
}

export const longDate = (d: Date | string) =>
  new Date(d).toLocaleDateString(localeOf(), { month: 'long', day: 'numeric', year: 'numeric' });

export const shortDate = (d: Date | string) =>
  new Date(d).toLocaleDateString(localeOf(), { month: 'short', day: 'numeric' });
