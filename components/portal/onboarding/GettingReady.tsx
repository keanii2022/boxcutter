'use client';

import { useEffect, useRef, useState } from 'react';
import type { StepProps } from './steps';
import { Button, haptic } from '../ui';
import { Icon } from '../Icon';
import { tr, useLang } from '@/lib/portal/lang';
import s from './GettingReady.module.css';

const items = () => [
  tr('Reading your answers', 'Leyendo tus respuestas'),
  tr('Setting up your box', 'Armando tu caja'),
  tr('Writing his first drafts', 'Escribiendo sus primeros borradores'),
  tr('Sending your plan to Keani', 'Enviando tu plan a Keani'),
];
const ITEM_COUNT = 4;
const FIRST_TICK_MS = 1000;
const TICK_MS = 950;
const ADVANCE_AFTER_LAST_MS = 900;

export function GettingReady({ next }: StepProps) {
  const [reduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [doneCount, setDoneCount] = useState(reduced ? ITEM_COUNT : 0);
  const { tx } = useLang();
  const nextRef = useRef(next);
  useEffect(() => { nextRef.current = next; });

  useEffect(() => {
    if (reduced) return;
    const timers = Array.from({ length: ITEM_COUNT }, (_, i) =>
      setTimeout(() => { haptic(6); setDoneCount(i + 1); }, FIRST_TICK_MS + i * TICK_MS),
    );
    const lastTick = FIRST_TICK_MS + (ITEM_COUNT - 1) * TICK_MS;
    timers.push(setTimeout(() => nextRef.current(), lastTick + ADVANCE_AFTER_LAST_MS));
    return () => timers.forEach(clearTimeout);
  }, [reduced]);

  const allDone = doneCount === ITEM_COUNT;

  return (
    <div className={s.ready}>
      <div className={s.hero}>
        <span className={s.orb} data-done={allDone} aria-hidden="true">
          <Icon name="box" size={34} />
        </span>
        <h1 className="p-title-m">{allDone ? tx('Jack is ready', 'Jack está listo') : tx('Jack is getting ready', 'Jack se está preparando')}</h1>
        <p className="p-body-2">{tx('This only takes a moment.', 'Esto toma solo un momento.')}</p>
      </div>

      <ol className={s.items} aria-live="polite">
        {items().map((item, i) => {
          const status = i < doneCount ? 'done' : i === doneCount ? 'active' : 'waiting';
          return (
            <li key={item} className={s.item} data-status={status}>
              <span className={s.mark} aria-hidden="true">
                {status === 'done' ? <Icon name="check" size={15} stroke={2.6} /> : <span className={s.spinner} />}
              </span>
              <span>{item}</span>
              <span className={s.srOnly}>{status === 'done' ? tx(', done', ', listo') : ''}</span>
            </li>
          );
        })}
      </ol>

      {reduced && (
        <div className="p-step-footer">
          <Button block icon="arrowRight" onClick={next}>{tx('Continue', 'Seguir')}</Button>
        </div>
      )}
    </div>
  );
}
