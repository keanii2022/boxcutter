'use client';

import { Icon } from '../Icon';
import { Sheet } from '../ui';
import { usePortal } from '@/lib/portal/store';
import { cyclePrice, money, planPrice } from '@/lib/portal/pricing';
import { addMonths, freeUntil, longDate, shortDate } from './dates';
import styles from './Account.module.css';

// Short version of PAYING in prototype/alley/jack/facts.js; keep the two in step.
const HOW_PAYING_WORKS = [
  'Pay setup up front and your first month is free, or pay it when Jack goes live after his tryout.',
  'Setup at go-live can be split into two payments.',
  'If a payment is missed, Jack pauses until it’s caught up.',
];

export function BillingSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state } = usePortal();
  const { plan, user } = state;
  if (!plan) return null;

  const founding = !!user?.founding;
  const price = planPrice(plan.id);
  const billed = cyclePrice(price.monthly, plan.cycle);
  const invoices = founding
    ? [
        { id: 'i1', at: plan.since, what: 'Setup', was: price.setup, paid: 0 },
        { id: 'i2', at: plan.since, what: `First year of ${price.name}`, was: billed.charge * (12 / billed.months), paid: 0 },
      ]
    : [
        { id: 'i1', at: plan.since, what: 'Setup', was: price.setup, paid: price.setup },
        { id: 'i2', at: plan.since, what: `${billed.label} · ${price.name}`, was: billed.charge, paid: billed.charge },
      ];

  return (
    <Sheet open={open} onClose={onClose} title="Billing">
      <div className={`p-list ${styles.sheetList}`}>
        <div className="p-row">
          <span className="p-row-icon"><Icon name="calendar" size={19} /></span>
          <span className="p-row-main">
            <span className="p-row-sub">Next charge</span>
            <span className="p-row-title">
              {founding ? `Free until ${longDate(freeUntil(plan.since))}` : `${money(billed.charge)} on ${longDate(addMonths(plan.since, billed.months))}`}
            </span>
          </span>
        </div>
        <div className="p-row">
          <span className="p-row-icon"><Icon name="card" size={19} /></span>
          <span className="p-row-main">
            <span className="p-row-sub">Payment method</span>
            <span className="p-row-title">{founding ? 'No card needed during your free year' : 'Card ending 0417'}</span>
          </span>
        </div>
      </div>

      <h3 className={styles.sheetHeading}>Invoices</h3>
      <ul className={`p-list ${styles.sheetList}`}>
        {invoices.map((inv) => (
          <li key={inv.id} className="p-row">
            <span className="p-row-icon"><Icon name="receipt" size={19} /></span>
            <span className="p-row-main">
              <span className="p-row-title">{inv.what}</span>
              <span className="p-row-sub">{shortDate(inv.at)}</span>
            </span>
            <span className={styles.amount}>
              {inv.paid < inv.was && <s>{money(inv.was)}</s>}
              <strong>{money(inv.paid)}</strong>
            </span>
          </li>
        ))}
      </ul>

      <h3 className={styles.sheetHeading}>How paying works</h3>
      <ul className={styles.howList}>
        {founding && <li>Your first year is a gift. When it ends, nothing is charged unless you choose to keep Jack.</li>}
        {!founding && HOW_PAYING_WORKS.map((line) => <li key={line}>{line}</li>)}
      </ul>
    </Sheet>
  );
}
