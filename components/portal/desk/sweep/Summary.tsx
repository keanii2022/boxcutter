'use client';

// The calm end of the sweep: what Jack now knows, and one obvious next step.
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { Icon } from '@/components/portal/Icon';
import { haptic } from '@/components/portal/ui';
import type { IconName, Sweep } from '@/lib/portal/types';
import { useLang } from '@/lib/portal/lang';
import s from './sweep.module.css';

interface Props {
  found: Sweep['found'];
  kept: number;
  dealt: number;
  sourcesLine: string;
  reduced: boolean;
}

function Count({ to, delay, reduced }: { to: number; delay: number; reduced: boolean }) {
  const { locale } = useLang();
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduced) { el.textContent = to.toLocaleString(locale); return; }
    let raf = 0;
    const start = performance.now() + delay;
    const tick = (now: number) => {
      const k = Math.min(1, Math.max(0, (now - start) / 700));
      el.textContent = Math.round(to * (1 - (1 - k) ** 3)).toLocaleString(locale);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, delay, reduced, locale]);
  return <span ref={ref}>0</span>;
}

export function Summary({ found, kept, dealt, sourcesLine, reduced }: Props) {
  const { tx } = useLang();
  const rows: { icon: IconName; n: number; word: string; next: string }[] = [
    {
      icon: 'repeat', n: found.regulars,
      word: found.regulars === 1 ? tx('regular', 'cliente fijo') : tx('regulars', 'clientes fijos'),
      next: tx('Nudges drafted when they’re due, for your OK', 'Recordatorios en borrador cuando les toque, para tu OK'),
    },
    {
      icon: 'dollar', n: found.unpaid,
      word: found.unpaid === 1 ? tx('person who owes you', 'persona que te debe') : tx('people who owe you', 'personas que te deben'),
      next: tx('Friendly reminders, for your OK', 'Recordatorios amables, para tu OK'),
    },
    {
      icon: 'receipt', n: found.quotes,
      word: found.quotes === 1 ? tx('open quote', 'cotización abierta') : tx('open quotes', 'cotizaciones abiertas'),
      next: tx('Follow-ups drafted, for your OK', 'Seguimientos en borrador, para tu OK'),
    },
    {
      icon: 'star', n: found.reviews,
      word: found.reviews === 1 ? tx('reviews', 'reseña') : tx('reviews', 'reseñas'),
      next: tx('Replies drafted for you to OK', 'Respuestas en borrador para tu OK'),
    },
  ];
  return (
    <div className={s.summary}>
      <span className={s.summaryBadge}><Icon name="check" size={28} stroke={2.4} /></span>
      <header className={s.head}>
        <h1 className="p-title">{tx('All sorted', 'Todo en orden')}</h1>
        <p className={s.sub}>{tx(`I read ${sourcesLine}. Here’s what I’ll work with.`, `Leí ${sourcesLine}. Con esto voy a trabajar.`)}</p>
      </header>

      <div className={s.resultCard}>
        <div className={s.resultHero}>
          <span className={s.resultBig}><Count to={found.clients} delay={0} reduced={reduced} /></span>
          <span className={s.resultBigLabel}>{found.clients === 1 ? tx('client I know now', 'cliente que ya conozco') : tx('clients I know now', 'clientes que ya conozco')}</span>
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
          {dealt
            ? kept === dealt
              ? tx(`You kept all ${dealt} people I showed you.`, dealt === 1 ? 'Guardaste a la persona que te mostré.' : `Guardaste a las ${dealt} personas que te mostré.`)
              : tx(`You kept ${kept} of the ${dealt} people I showed you.`, `Guardaste ${kept} de las ${dealt} personas que te mostré.`)
            : tx('No one new since last time. Everyone’s already on your desk.', 'Nadie nuevo desde la última vez. Todos ya están en tu escritorio.')}
        </p>
      </div>

      <div className="p-step-footer">
        <Link href="/portal/desk" className="p-btn p-btn--primary p-btn--block" onClick={() => haptic()}>{tx('Go to your desk', 'Ir a tu escritorio')}</Link>
        <Link href="/portal/desk/regulars" className="p-btn p-btn--ghost p-btn--block" onClick={() => haptic()}>{tx('See your regulars', 'Ver tus clientes fijos')}</Link>
      </div>
    </div>
  );
}
