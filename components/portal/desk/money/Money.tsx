'use client';

// Money: what Jack helped bring in. A coin jar fills as the total counts up; below, where it came from, each row tied to its tool.
import Link from 'next/link';
import { useMemo } from 'react';
import { Icon } from '@/components/portal/Icon';
import { haptic } from '@/components/portal/ui';
import { money } from '@/lib/portal/pricing';
import { usePortal } from '@/lib/portal/store';
import type { IconName } from '@/lib/portal/types';
import { CountUp } from './CountUp';
import { Jar } from './Jar';
import { jarLevel, moneySummary, type MoneySource } from './moneyLogic';
import { useLang } from '@/lib/portal/lang';
import s from './money.module.css';

const ICONS: Record<MoneySource['id'], IconName> = { paid: 'receipt', rebooked: 'repeat', leads: 'users', reviews: 'star' };
const COUNT_MS = 1500;
const COUNT_DELAY = 220;

export function Money() {
  const { state } = usePortal();
  const { tx, lang } = useLang();
  // moneySummary's titles come from tr(), so a language switch has to recompute it.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const summary = useMemo(() => moneySummary(state), [state, lang]);
  const { total, previous, sources, owed } = summary;
  const change = previous > 0 ? Math.round(((total - previous) / previous) * 100) : null;

  return (
    <main className={`p-screen ${s.screen}`}>
      <Link href="/portal/desk" className="p-back" onClick={() => haptic()}>
        <Icon name="arrowLeft" size={18} />{tx('Desk', 'Escritorio')}
      </Link>

      <header className="p-page-header">
        <span className="p-eyebrow">{tx('Money', 'Dinero')}</span>
        <h1 className="p-title">{tx('Last 30 days', 'Últimos 30 días')}</h1>
      </header>

      <section className={s.hero} aria-label={tx(`${money(total)} Jack helped bring in over the last 30 days`, `${money(total)} que Jack te ayudó a ganar en los últimos 30 días`)}>
        <Jar level={jarLevel(total, previous)} />
        <div className={s.heroText}>
          <CountUp className={s.total} value={total} format={money} ms={COUNT_MS} delay={COUNT_DELAY} />
          <p className={s.totalLine}>{tx('Jack helped bring in over the last 30 days', 'que Jack te ayudó a ganar en los últimos 30 días')}</p>
          {change !== null && (
            <span className={s.change} data-up={change >= 0}>
              {change >= 0 && <Icon name="trendUp" size={15} stroke={2.2} />}
              {change >= 0
                ? tx(`${change}% more than the month before`, `${change}% más que el mes anterior`)
                : tx(`${-change}% under the month before`, `${-change}% menos que el mes anterior`)}
            </span>
          )}
        </div>
      </section>

      <section className={s.sources} aria-label={tx('Where it came from', 'De dónde vino')}>
        <h2 className={s.sectionTitle}>{tx('Where it came from', 'De dónde vino')}</h2>
        <ul className={s.list}>
          {sources.map((src, i) => (
            <li key={src.id} style={{ animationDelay: `${520 + i * 70}ms` }} className={s.item}>
              <Link href={src.href} className={s.row} onClick={() => haptic()}>
                <span className={s.rowIcon}><Icon name={ICONS[src.id]} size={19} /></span>
                <span className={s.rowMain}>
                  <span className={s.rowTitle}>{src.title}</span>
                  <span className={s.rowSub}>{src.sub}</span>
                  {src.amount !== null && total > 0 && (
                    <span className={s.share}><span style={{ width: `${Math.max(4, (src.amount / total) * 100)}%`, animationDelay: `${700 + i * 90}ms` }} /></span>
                  )}
                </span>
                <span className={s.rowEnd}>
                  {src.amount !== null && <span className={s.rowAmount}>{money(src.amount)}</span>}
                  <Icon name="chevronRight" size={17} />
                </span>
              </Link>
            </li>
          ))}
        </ul>

        {owed.count > 0 && (
          <Link href="/portal/desk/quotes" className={s.owed} onClick={() => haptic()}>
            <Icon name="hourglass" size={16} />
            <span>
              <strong>{money(owed.amount)}</strong>
              {tx(
                ` still owed on ${owed.count === 1 ? '1 invoice' : `${owed.count} invoices`}`,
                ` pendientes de ${owed.count === 1 ? '1 factura' : `${owed.count} facturas`}`,
              )}
            </span>
            <Icon name="chevronRight" size={15} />
          </Link>
        )}
      </section>
    </main>
  );
}
