'use client';

// Beat 3's words and numbers. Owns the clock: one rAF loop moves it, the counters and the 3D scene both read it.
import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/portal/Icon';
import { Button, haptic } from '@/components/portal/ui';
import type { Sweep } from '@/lib/portal/types';
import { SORT_SECONDS, countAt, type FoundKey, type SweepScript } from './script';
import type { SweepClock } from './SweepCanvas';
import { useLang } from '@/lib/portal/lang';
import s from './sweep.module.css';

const COUNTERS: { key: FoundKey; en: string; es: string }[] = [
  { key: 'clients', en: 'clients', es: 'clientes' },
  { key: 'regulars', en: 'regulars', es: 'fijos' },
  { key: 'quotes', en: 'quotes', es: 'cotizaciones' },
  { key: 'unpaid', en: 'owe you', es: 'te deben' },
  { key: 'reviews', en: 'reviews', es: 'reseñas' },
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
  const { tx, locale } = useLang();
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
        el.textContent = counts[key].toLocaleString(locale);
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
  }, [script, found, clock, reduced, locale]);

  const togglePause = () => {
    const next = !paused;
    setClockPaused(clock, next);
    setPaused(next);
  };

  const status = finished
    ? tx(`Done. ${found.clients.toLocaleString(locale)} clients, all sorted.`, `Listo. ${found.clients.toLocaleString(locale)} clientes, todo en orden.`)
    : paused
      ? tx('Paused. Nothing moves until you say.', 'En pausa. Nada se mueve hasta que digas.')
      : script.lines[line]?.text ?? tx('Opening up...', 'Abriendo...');

  return (
    <div className={s.sorting} data-reduced={reduced}>
      <ol className={s.counters} aria-label={tx('What I’ve found so far', 'Lo que llevo encontrado')}>
        {COUNTERS.map(({ key, en, es }, i) => (
          <li key={key} className={s.counter}>
            <span className={s.counterNum} ref={(el) => { nums.current[i] = el; }}>0</span>
            <span className={s.counterLabel}>{tx(en, es)}</span>
          </li>
        ))}
      </ol>

      <div className={s.stageGap} aria-hidden="true">
        {reduced && <span className={s.reducedNote}>{tx('I’m reading quietly. Numbers update as I go.', 'Estoy leyendo en silencio. Los números suben mientras avanzo.')}</span>}
      </div>

      <div className={s.sortFoot}>
        <p className={s.status} aria-live="polite" data-done={finished}>
          <span key={status} className={s.statusText}><span className={s.statusDot} data-paused={paused} />{status}</span>
        </p>
        <div className={s.sortButtons} data-hidden={finished}>
          <Button variant="secondary" small icon={paused ? 'play' : 'pause'} onClick={togglePause}>{paused ? tx('Keep going', 'Seguir') : tx('Pause', 'Pausar')}</Button>
          <button type="button" className={s.stopBtn} onClick={() => { haptic(12); onStop(); }}>
            <Icon name="x" size={16} />{tx('Stop', 'Parar')}
          </button>
        </div>
      </div>
    </div>
  );
}
