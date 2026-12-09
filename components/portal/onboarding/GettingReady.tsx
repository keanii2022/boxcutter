'use client';

import { useEffect, useRef, useState } from 'react';
import type { StepProps } from './steps';
import { Button, haptic } from '../ui';
import { Icon } from '../Icon';
import s from './GettingReady.module.css';

const ITEMS = ['Reading your answers', 'Setting up your box', 'Writing his first drafts', 'Sending your plan to Keani'];
const FIRST_TICK_MS = 1000;
const TICK_MS = 950;
const ADVANCE_AFTER_LAST_MS = 900;

export function GettingReady({ next }: StepProps) {
  const [reduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [doneCount, setDoneCount] = useState(reduced ? ITEMS.length : 0);
  const nextRef = useRef(next);
  useEffect(() => { nextRef.current = next; });

  useEffect(() => {
    if (reduced) return;
    const timers = ITEMS.map((_, i) =>
      setTimeout(() => { haptic(6); setDoneCount(i + 1); }, FIRST_TICK_MS + i * TICK_MS),
    );
    const lastTick = FIRST_TICK_MS + (ITEMS.length - 1) * TICK_MS;
    timers.push(setTimeout(() => nextRef.current(), lastTick + ADVANCE_AFTER_LAST_MS));
    return () => timers.forEach(clearTimeout);
  }, [reduced]);

  const allDone = doneCount === ITEMS.length;

  return (
    <div className={s.ready}>
      <div className={s.hero}>
        <span className={s.orb} data-done={allDone} aria-hidden="true">
          <Icon name="box" size={34} />
        </span>
        <h1 className="p-title-m">{allDone ? 'Jack is ready' : 'Jack is getting ready'}</h1>
        <p className="p-body-2">This only takes a moment.</p>
      </div>

      <ol className={s.items} aria-live="polite">
        {ITEMS.map((item, i) => {
          const status = i < doneCount ? 'done' : i === doneCount ? 'active' : 'waiting';
          return (
            <li key={item} className={s.item} data-status={status}>
              <span className={s.mark} aria-hidden="true">
                {status === 'done' ? <Icon name="check" size={15} stroke={2.6} /> : <span className={s.spinner} />}
              </span>
              <span>{item}</span>
              <span className={s.srOnly}>{status === 'done' ? ', done' : ''}</span>
            </li>
          );
        })}
      </ol>

      {reduced && (
        <div className="p-step-footer">
          <Button block icon="arrowRight" onClick={next}>Continue</Button>
        </div>
      )}
    </div>
  );
}
