// Prices come from the same facts Jack quotes on the site, so the portal can never disagree with him.
// (PLAN.md Step 64's older $2,500 setup was replaced by these on 2026-12-04.)
import { PLANS, FOUNDING, QUARTERLY_DISCOUNT, YEARLY_MONTHS_PAID } from '../../prototype/alley/jack/facts.js';
import { tr } from './lang';
import type { CallsPerDay, Cycle, PlanId } from './types';

export interface PlanPrice {
  id: PlanId;
  name: string;
  role: string;
  /** What the plan covers in plain words, so a plan name never reads like a second person. */
  does: string;
  monthly: number;
  setup: number;
  phone: boolean;
}

export function planPrice(id: PlanId, { founding = false } = {}): PlanPrice {
  const plan = PLANS.find((p: { id: string }) => p.id === id)!;
  const isFounding = founding && FOUNDING.plan === id;
  return {
    id,
    name: plan.name,
    role: plan.phone ? tr(plan.role, 'el profesional') : tr(plan.role, 'el de medio tiempo'),
    does: plan.phone ? tr('Texts, email, DMs and your phone', 'Textos, correo, mensajes directos y tu teléfono') : tr('Texts, email and DMs', 'Textos, correo y mensajes directos'),
    monthly: isFounding ? FOUNDING.monthly : plan.monthly[0],
    setup: isFounding ? FOUNDING.setup : plan.setup,
    phone: plan.phone,
  };
}

/** The one tap question picks the hire: phone calls need Jacques; past ~15 a day Keani quotes it. */
export function planFor(calls: CallsPerDay | undefined): PlanId | 'quote' {
  if (calls === 'packed') return 'quote';
  if (calls === 'some' || calls === 'busy') return 'jacques'; // 'busy' only in older saved answers
  return 'jack';
}

export interface CyclePrice {
  cycle: Cycle;
  /** What they pay each time they're billed. */
  charge: number;
  /** Months that charge covers. */
  months: number;
  /** Per-month equivalent, rounded. */
  perMonth: number;
  saving: number;
  label: string;
  note: string;
}

export function cyclePrice(monthly: number, cycle: Cycle): CyclePrice {
  if (cycle === 'quarterly') {
    const charge = Math.round(monthly * 3 * (1 - QUARTERLY_DISCOUNT));
    return { cycle, charge, months: 3, perMonth: Math.round(charge / 3), saving: monthly * 3 - charge, label: tr('Quarterly', 'Trimestral'), note: tr('10% off', '10% menos') };
  }
  if (cycle === 'yearly') {
    const charge = monthly * YEARLY_MONTHS_PAID;
    return { cycle, charge, months: 12, perMonth: Math.round(charge / 12), saving: monthly * 12 - charge, label: tr('Yearly', 'Anual'), note: tr('17% off · 2 months free', '17% menos · 2 meses gratis') };
  }
  return { cycle, charge: monthly, months: 1, perMonth: monthly, saving: 0, label: tr('Monthly', 'Mensual'), note: tr('Cancel anytime', 'Cancela cuando quieras') };
}

export const money = (n: number) => `$${n.toLocaleString('en-US')}`;
