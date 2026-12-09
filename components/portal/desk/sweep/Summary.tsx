'use client';

// The calm end of the sweep: what Jack now knows, and one obvious next step.
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { Icon } from '@/components/portal/Icon';
import { haptic } from '@/components/portal/ui';
import type { IconName, Sweep } from '@/lib/portal/types';
import s from './sweep.module.css';

interface Props {
  found: Sweep['found'];
  kept: number;
  dealt: number;
  sourcesLine: string;
  reduced: boolean;
}

function Count({ to, delay, reduced }: { to: number; delay: number; reduced: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduced) { el.textContent = to.toLocaleString('en-US'); return; }
    let raf = 0;
    const start = performance.now() + delay;
    const tick = (now: number) => {
      const k = Math.min(1, Math.max(0, (now - start) / 700));
      el.textContent = Math.round(to * (1 - (1 - k) ** 3)).toLocaleString('en-US');
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, delay, reduced]);
  return <span ref={ref}>0</span>;
}

export function Summary({ found, kept, dealt, sourcesLine, reduced }: Props) {
  const rows: { icon: IconName; n: number; word: string; next: string }[] = [
    { icon: 'repeat', n: found.regulars, word: found.regulars === 1 ? 'regular' : 'regulars', next: 'Nudges drafted when they’re due, for your OK' },
    { icon: 'dollar', n: found.unpaid, word: found.unpaid === 1 ? 'person who owes you' : 'people who owe you', next: 'Friendly reminders, for your OK' },
    { icon: 'receipt', n: found.quotes, word: found.quotes === 1 ? 'open quote' : 'open quotes', next: 'Follow-ups drafted, for your OK' },
    { icon: 'star', n: found.reviews, word: 'reviews', next: 'Replies drafted for you to OK' },
  ];
  return (
    <div className={s.summary}>
      <span className={s.summaryBadge}><Icon name="check" size={28} stroke={2.4} /></span>
      <header className={s.head}>
        <h1 className="p-title">All sorted</h1>
        <p className={s.sub}>I read {sourcesLine}. Here’s what I’ll work with.</p>
      </header>

      <div className={s.resultCard}>
        <div className={s.resultHero}>
          <span className={s.resultBig}><Count to={found.clients} delay={0} reduced={reduced} /></span>
          <span className={s.resultBigLabel}>clients I know now</span>
        </div>
        <ul className={s.resultRows}>
          {rows.map((r, i) => (
            <li key={r.icon} className={s.resultRow} style={{ animationDelay: `${180 + i * 90}ms` }}>
              <span className={s.resultIcon}><Icon name={r.icon} size={18} /></span>
              <span className={s.resultMain}>
                <span className={s.resultLine}><strong><Count to={r.n} delay={180 + i * 90} reduced={reduced} /></strong> {r.word}</span>
                <span className={s.resultNext}>{r.next}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className={s.resultFoot}>
          {dealt ? (kept === dealt ? `You kept all ${dealt} people I showed you.` : `You kept ${kept} of the ${dealt} people I showed you.`) : 'No one new since last time. Everyone’s already on your desk.'}
        </p>
      </div>

      <div className="p-step-footer">
        <Link href="/portal/desk" className="p-btn p-btn--primary p-btn--block" onClick={() => haptic()}>Go to your desk</Link>
        <Link href="/portal/desk/regulars" className="p-btn p-btn--ghost p-btn--block" onClick={() => haptic()}>See your regulars</Link>
      </div>
    </div>
  );
}
