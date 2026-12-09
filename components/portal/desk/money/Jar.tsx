'use client';

// The coin jar: glass, a gold fill that rises on arrival, and coins that drop through the mouth and bounce.
// Pure CSS so it's instant; the rise and drops are keyframes, nothing runs per frame in JS.
import type { CSSProperties } from 'react';
import s from './money.module.css';

/** Where each coin lands across the jar (%), when it drops (ms) and how it settles (deg). Hand-placed so the pile looks tossed, not gridded. */
const COINS = [
  { x: 22, at: 260, tilt: -14 },
  { x: 58, at: 420, tilt: 10 },
  { x: 38, at: 580, tilt: -4 },
  { x: 70, at: 730, tilt: 18 },
  { x: 14, at: 880, tilt: 8 },
  { x: 48, at: 1030, tilt: -16 },
  { x: 30, at: 1180, tilt: 12 },
  { x: 62, at: 1320, tilt: -8 },
];

export function Jar({ level, mini = false, className = '' }: { level: number; mini?: boolean; className?: string }) {
  // Any money at all shows a visible layer; an empty jar keeps just a sliver of gold at the bottom.
  const shown = level > 0 ? Math.min(Math.max(level, 0.1), 0.92) : 0.03;
  const style = { '--level': `${Math.round(shown * 100)}%` } as CSSProperties;
  return (
    <div className={`${mini ? s.jarMini : s.jar} ${className}`} style={style} aria-hidden="true">
      <span className={s.rim} />
      <span className={s.glass}>
        <span className={s.fill}>
          {!mini && COINS.map((c, i) => (
            <span
              key={i}
              className={s.coin}
              style={{ '--x': `${c.x}%`, '--at': `${c.at}ms`, '--tilt': `${c.tilt}deg` } as CSSProperties}
            />
          ))}
        </span>
        <span className={s.shine} />
      </span>
    </div>
  );
}
