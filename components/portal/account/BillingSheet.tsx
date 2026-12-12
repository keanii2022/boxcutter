'use client';

import { Icon } from '../Icon';
import { Sheet } from '../ui';
import { usePortal } from '@/lib/portal/store';
import { tr, useLang } from '@/lib/portal/lang';
import { cyclePrice, money, planPrice } from '@/lib/portal/pricing';
import { addMonths, freeUntil, longDate, shortDate } from './dates';
import styles from './Account.module.css';

// Short version of PAYING in prototype/alley/jack/facts.js; keep the two in step.
const howPayingWorks = () => [
  tr('Pay setup up front and your first month is free, or pay it when Jack goes live after his tryout.', 'Paga la instalación por adelantado y tu primer mes es gratis, o págala cuando Jack empiece después de su prueba.'),
  tr('Setup at go-live can be split into two payments.', 'La instalación al empezar se puede dividir en dos pagos.'),
  tr('If a payment is missed, Jack pauses until it’s caught up.', 'Si falta un pago, Jack se pausa hasta que se ponga al día.'),
];

export function BillingSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state } = usePortal();
  const { tx } = useLang();
  const { plan, user } = state;
  if (!plan) return null;

  const founding = !!user?.founding;
  const price = planPrice(plan.id);
  const billed = cyclePrice(price.monthly, plan.cycle);
  const invoices = founding
    ? [
        { id: 'i1', at: plan.since, what: tx('Setup', 'Instalación'), was: price.setup, paid: 0 },
        { id: 'i2', at: plan.since, what: tx(`First year of ${price.name}`, `Primer año de ${price.name}`), was: billed.charge * (12 / billed.months), paid: 0 },
      ]
    : [
        { id: 'i1', at: plan.since, what: tx('Setup', 'Instalación'), was: price.setup, paid: price.setup },
        { id: 'i2', at: plan.since, what: `${billed.label} · ${price.name}`, was: billed.charge, paid: billed.charge },
      ];

  return (
    <Sheet open={open} onClose={onClose} title={tx('Billing', 'Pagos')}>
      <div className={`p-list ${styles.sheetList}`}>
        <div className="p-row">
          <span className="p-row-icon"><Icon name="calendar" size={19} /></span>
          <span className="p-row-main">
            <span className="p-row-sub">{tx('Next charge', 'Próximo cobro')}</span>
            <span className="p-row-title">
              {founding
                ? tx(`Free until ${longDate(freeUntil(plan.since))}`, `Gratis hasta el ${longDate(freeUntil(plan.since))}`)
                : tx(`${money(billed.charge)} on ${longDate(addMonths(plan.since, billed.months))}`, `${money(billed.charge)} el ${longDate(addMonths(plan.since, billed.months))}`)}
            </span>
          </span>
        </div>
        <div className="p-row">
          <span className="p-row-icon"><Icon name="card" size={19} /></span>
          <span className="p-row-main">
            <span className="p-row-sub">{tx('Payment method', 'Forma de pago')}</span>
            <span className="p-row-title">{founding ? tx('No card needed during your free year', 'No necesitas tarjeta en tu año gratis') : tx('Card ending 0417', 'Tarjeta que termina en 0417')}</span>
          </span>
        </div>
      </div>

      <h3 className={styles.sheetHeading}>{tx('Invoices', 'Facturas')}</h3>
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

      <h3 className={styles.sheetHeading}>{tx('How paying works', 'Cómo funcionan los pagos')}</h3>
      <ul className={styles.howList}>
        {founding && <li>{tx('Your first year is a gift. When it ends, nothing is charged unless you choose to keep Jack.', 'Tu primer año es un regalo. Cuando termine, no se cobra nada a menos que decidas quedarte con Jack.')}</li>}
        {!founding && howPayingWorks().map((line) => <li key={line}>{line}</li>)}
      </ul>
    </Sheet>
  );
}
