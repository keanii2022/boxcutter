'use client';

// Top of Home: this month's total in a small jar, plus three numbers that say what today needs. The whole card opens Money.
import Link from 'next/link';
import { useMemo } from 'react';
import { Icon } from '@/components/portal/Icon';
import { haptic } from '@/components/portal/ui';
import { money } from '@/lib/portal/pricing';
import { usePortal } from '@/lib/portal/store';
import { CountUp } from './CountUp';
import { Jar } from './Jar';
import { jarLevel, moneySummary, todayStats } from './moneyLogic';
import { useLang } from '@/lib/portal/lang';
import s from './money.module.css';

export function HomeScoreboard() {
  const { state } = usePortal();
  const { tx } = useLang();
  const { total, previous } = useMemo(() => moneySummary(state), [state]);
  const stats = useMemo(() => todayStats(state), [state]);
  const items = [
    { id: 'calls', n: stats.callsToday, label: stats.callsToday === 1 ? tx('call to make', 'llamada por hacer') : tx('calls to make', 'llamadas por hacer') },
    { id: 'unpaid', n: stats.unpaid, label: stats.unpaid === 1 ? tx('unpaid invoice', 'factura sin pagar') : tx('unpaid invoices', 'facturas sin pagar') },
    { id: 'regulars', n: stats.regularsDue, label: stats.regularsDue === 1 ? tx('regular due', 'cliente fijo pendiente') : tx('regulars due', 'clientes fijos pendientes') },
  ];

  return (
    <Link href="/portal/desk/money" className={s.board} onClick={() => haptic()} aria-label={`${tx(`${money(total)} Jack helped bring in over the last 30 days.`, `${money(total)} que Jack te ayudó a ganar en los últimos 30 días.`)} ${items.map((i) => `${i.n} ${i.label}`).join(', ')}.`}>
      <Jar level={jarLevel(total, previous)} mini />
      <span className={s.boardMain}>
        <CountUp className={s.boardTotal} value={total} format={money} ms={1100} delay={150} />
        <span className={s.boardLine}>{tx('Jack helped bring in, last 30 days', 'que Jack te ayudó a ganar, últimos 30 días')}</span>
      </span>
      <span className={s.boardChevron}><Icon name="chevronRight" size={18} /></span>
      <span className={s.stats}>
        {items.map((i) => (
          <span key={i.id} className={s.stat} data-hot={i.n > 0}>
            <span className={s.statNum}>{i.n}</span>
            <span className={s.statLabel}>{i.label}</span>
          </span>
        ))}
      </span>
    </Link>
  );
}
