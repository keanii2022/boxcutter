'use client';

// Beat 2: how far back Jack reads. A strip of time you drag: the lit part, from the handle to "Now", is what he reads.
import { useRef, useState } from 'react';
import { Button, haptic } from '@/components/portal/ui';
import { SWEEP_RANGES, rangeLabel, sweepVolume } from '@/lib/portal/desk/sweep';
import { localeOf, tr, useLang } from '@/lib/portal/lang';
import type { AccountId, SweepRange } from '@/lib/portal/types';
import { listWords } from './words';
import s from './sweep.module.css';

/** Where each stop sits on the strip (0 = far left, 1 = Now). Stops are evenly spaced even though time isn't. */
const STOP_X = [0.8, 0.58, 0.33, 0.06];
const TICKS_PER_YEAR = 4;

/** Strip position to years back, linear between stops. */
function yearsAt(x: number) {
  const pts = [{ x: 1, y: 0 }, ...SWEEP_RANGES.map((r, i) => ({ x: STOP_X[i], y: r.years }))];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    if (x <= a.x && x >= b.x) return a.y + ((a.x - x) / (a.x - b.x)) * (b.y - a.y);
  }
  return x > 1 ? 0 : SWEEP_RANGES[SWEEP_RANGES.length - 1].years;
}
function xAt(years: number) {
  const pts = [{ x: 1, y: 0 }, ...SWEEP_RANGES.map((r, i) => ({ x: STOP_X[i], y: r.years }))];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    if (years >= a.y && years <= b.y) return a.x - ((years - a.y) / (b.y - a.y)) * (a.x - b.x);
  }
  return STOP_X[STOP_X.length - 1];
}

const nice = (n: number) => (n >= 1000 ? Math.round(n / 100) * 100 : n >= 100 ? Math.round(n / 10) * 10 : Math.max(1, Math.round(n)));

export function estimateLine(sources: AccountId[], years: number) {
  const parts = sweepVolume()
    .filter((v) => v.from.some((id) => sources.includes(id)))
    .map((v) => ({ n: nice(v.perYear * years * (v.from.filter((id) => sources.includes(id)).length > 1 ? 1.4 : 1)), word: v.word }))
    .sort((a, b) => b.n - a.n)
    .slice(0, 3)
    .map((p) => `${p.n.toLocaleString(localeOf())} ${p.word}`);
  return parts.length ? tr(`About ${listWords(parts)}`, `Unos ${listWords(parts)}`) : '';
}

/** The big readout: stop names when settled, live months or years while dragging between them. */
function spanWords(years: number) {
  const months = Math.round(years * 12);
  if (months === 12) return tr('1 year', '1 año');
  if (months < 24) return tr(`${months} months`, `${months} meses`);
  const y = Math.round(years * 2) / 2;
  const n = y % 1 ? y.toLocaleString(localeOf(), { minimumFractionDigits: 1 }) : String(y);
  return tr(`${n} years`, `${n} años`);
}

function sinceWords(years: number, isAll: boolean) {
  if (isAll) return tr('As far back as your apps go', 'Hasta donde lleguen tus apps');
  const d = new Date(Date.now() - years * 365 * 86_400_000);
  const since = d.toLocaleDateString(localeOf(), { month: 'long', year: 'numeric' });
  return tr(`Since ${since}`, `Desde ${since}`);
}

interface Props {
  sources: AccountId[];
  range: SweepRange;
  setRange: (r: SweepRange) => void;
  onBack: () => void;
  onStart: () => void;
}

export function Range({ sources, range, setRange, onBack, onStart }: Props) {
  const { tx } = useLang();
  const stop = SWEEP_RANGES.findIndex((r) => r.id === range);
  const [x, setX] = useState(STOP_X[stop]);
  const [dragging, setDragging] = useState(false);
  const track = useRef<HTMLDivElement>(null);
  const lastStop = useRef(stop);

  const nearest = (pos: number) => STOP_X.reduce((best, sx, i) => (Math.abs(sx - pos) < Math.abs(STOP_X[best] - pos) ? i : best), 0);

  const moveTo = (clientX: number) => {
    const r = track.current!.getBoundingClientRect();
    const pos = Math.min(STOP_X[0], Math.max(STOP_X[3], (clientX - r.left) / r.width));
    setX(pos);
    const n = nearest(pos);
    if (n !== lastStop.current) { lastStop.current = n; haptic(6); }
  };
  const settle = (i: number) => {
    setX(STOP_X[i]);
    lastStop.current = i;
    setRange(SWEEP_RANGES[i].id);
  };

  const years = yearsAt(x);
  const shown = dragging ? nearest(x) : stop;
  const isAll = x <= STOP_X[3] + 0.03;
  const onStop = STOP_X.findIndex((sx) => Math.abs(sx - x) < 0.015);
  const big = onStop >= 0 ? rangeLabel(SWEEP_RANGES[onStop].id) : isAll ? tx('Everything', 'Todo') : spanWords(years);
  const ticks = Array.from({ length: Math.round(SWEEP_RANGES[3].years * TICKS_PER_YEAR) + 1 }, (_, i) => i / TICKS_PER_YEAR);

  return (
    <>
      <header className={s.head}>
        <h1 className="p-title">{tx('How far back?', '¿Qué tan atrás?')}</h1>
        <p className={s.sub}>{tx('Older emails turn up past clients worth a hello.', 'Los correos viejos traen clientes pasados que vale la pena saludar.')}</p>
      </header>

      <div className={s.rangeReadout} aria-hidden="true">
        <span className={s.rangeBig}>{big}</span>
        <span className={s.rangeSince}>{sinceWords(years, isAll)}</span>
      </div>

      <div
        ref={track}
        className={s.strip}
        data-dragging={dragging}
        role="slider"
        tabIndex={0}
        aria-label={tx('How far back Jack reads', 'Qué tan atrás lee Jack')}
        aria-valuemin={0}
        aria-valuemax={3}
        aria-valuenow={stop}
        aria-valuetext={rangeLabel(SWEEP_RANGES[stop].id)}
        style={{ '--x': x } as React.CSSProperties}
        onPointerDown={(e) => {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          setDragging(true);
          moveTo(e.clientX);
        }}
        onPointerMove={(e) => { if (dragging) moveTo(e.clientX); }}
        onPointerUp={() => { setDragging(false); settle(nearest(x)); haptic(10); }}
        onPointerCancel={() => { setDragging(false); settle(nearest(x)); }}
        onKeyDown={(e) => {
          const step = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowRight' || e.key === 'ArrowDown' ? -1 : 0;
          if (!step) return;
          e.preventDefault();
          settle(Math.min(3, Math.max(0, stop + step)));
          haptic(6);
        }}
      >
        <div className={s.stripLit} />
        <div className={s.ticks} aria-hidden="true">
          {ticks.map((y) => (
            <span
              key={y}
              className={s.tick}
              data-year={Number.isInteger(y) ? '' : undefined}
              data-in={y <= years + 0.001 ? '' : undefined}
              style={{ left: `${xAt(y) * 100}%` }}
            />
          ))}
        </div>
        <div className={s.handle} aria-hidden="true"><span className={s.knob} /></div>
        <span className={s.now} aria-hidden="true">{tx('Now', 'Hoy')}</span>
      </div>
      <div className={s.stops} aria-hidden="true">
        {SWEEP_RANGES.map((r, i) => (
          <button key={r.id} type="button" tabIndex={-1} className={s.stop} data-on={i === shown} style={{ left: `${STOP_X[i] * 100}%` }} onClick={() => { settle(i); haptic(8); }}>
            {r.id === 'all' ? tx('All', 'Todo') : tx(rangeLabel(r.id).replace('months', 'mo').replace('years', 'yrs').replace('year', 'yr'), rangeLabel(r.id))}
          </button>
        ))}
      </div>

      <p className={s.estimate} aria-live="polite">{estimateLine(sources, years)}</p>

      <div className="p-step-footer">
        <Button block icon="play" onClick={onStart}>{tx('Start the sweep', 'Empezar el repaso')}</Button>
        <Button variant="ghost" block onClick={onBack}>{tx('Change apps', 'Cambiar apps')}</Button>
      </div>
    </>
  );
}
