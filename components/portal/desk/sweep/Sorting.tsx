'use client';

// Beat 3's words and numbers. Owns the clock: one rAF loop moves it, the counters and the 3D scene both read it.
import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/portal/Icon';
import { Button, haptic } from '@/components/portal/ui';
import type { Sweep } from '@/lib/portal/types';
import { SORT_SECONDS, countAt, type FoundKey, type SweepScript } from './script';
import type { SweepClock } from './SweepCanvas';
import s from './sweep.module.css';

const COUNTERS: { key: FoundKey; label: string }[] = [
  { key: 'clients', label: 'clients' },
  { key: 'regulars', label: 'regulars' },
  { key: 'quotes', label: 'quotes' },
  { key: 'unpaid', label: 'owe you' },
  { key: 'reviews', label: 'reviews' },
];

function setClockPaused(clock: React.RefObject<SweepClock>, paused: boolean) {
  clock.current.paused = paused;
}

/** How long the finished scene holds before the cards take over. */
const HOLD_AFTER = 1.3;

interface Props {
  script: SweepScript;
  found: Sweep['found'];
  clock: React.RefObject<SweepClock>;
  reduced: boolean;
  onFinish: () => void;
  onStop: () => void;
}

export function Sorting({ script, found, clock, reduced, onFinish, onStop }: Props) {
  const [paused, setPaused] = useState(false);
  const [line, setLine] = useState(0);
  const [finished, setFinished] = useState(false);
  const nums = useRef<(HTMLElement | null)[]>([]);
  const shown = useRef<Sweep['found']>({ clients: 0, regulars: 0, quotes: 0, unpaid: 0, reviews: 0 });
  const finishRef = useRef(onFinish);
  useEffect(() => { finishRef.current = onFinish; });

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let lineIdx = 0;
    let doneAt = -1;
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const c = clock.current;
      if (!c.paused) c.t += dt;
      const t = c.t;

      const counts = t >= SORT_SECONDS ? found : countAt(script, found, t);
      COUNTERS.forEach(({ key }, i) => {
        if (counts[key] === shown.current[key]) return;
        shown.current[key] = counts[key];
        const el = nums.current[i];
        if (!el) return;
        el.textContent = counts[key].toLocaleString('en-US');
        if (!reduced) el.animate([{ transform: 'scale(1.16)', color: 'var(--p-orange-soft)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
      });

      let idx = lineIdx;
      while (idx + 1 < script.lines.length && script.lines[idx + 1].at <= t) idx++;
      if (idx !== lineIdx) { lineIdx = idx; setLine(idx); }

      if (t >= SORT_SECONDS && doneAt < 0) { doneAt = t; setFinished(true); haptic(20); }
      if (doneAt >= 0 && t >= doneAt + HOLD_AFTER) { finishRef.current(); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [script, found, clock, reduced]);

  const togglePause = () => {
    const next = !paused;
    setClockPaused(clock, next);
    setPaused(next);
  };

  const status = finished
    ? `Done. ${found.clients.toLocaleString('en-US')} clients, all sorted.`
    : paused ? 'Paused. Nothing moves until you say.' : script.lines[line]?.text ?? 'Opening up...';

  return (
    <div className={s.sorting} data-reduced={reduced}>
      <ol className={s.counters} aria-label="What I’ve found so far">
        {COUNTERS.map(({ key, label }, i) => (
          <li key={key} className={s.counter}>
            <span className={s.counterNum} ref={(el) => { nums.current[i] = el; }}>0</span>
            <span className={s.counterLabel}>{label}</span>
          </li>
        ))}
      </ol>

      <div className={s.stageGap} aria-hidden="true">
        {reduced && <span className={s.reducedNote}>I’m reading quietly. Numbers update as I go.</span>}
      </div>

      <div className={s.sortFoot}>
        <p className={s.status} aria-live="polite" data-done={finished}>
          <span key={status} className={s.statusText}><span className={s.statusDot} data-paused={paused} />{status}</span>
        </p>
        <div className={s.sortButtons} data-hidden={finished}>
          <Button variant="secondary" small icon={paused ? 'play' : 'pause'} onClick={togglePause}>{paused ? 'Keep going' : 'Pause'}</Button>
          <button type="button" className={s.stopBtn} onClick={() => { haptic(12); onStop(); }}>
            <Icon name="x" size={16} />Stop
          </button>
        </div>
      </div>
    </div>
  );
}
