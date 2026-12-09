'use client';

import { useEffect, useRef, useState } from 'react';
import { money } from '@/lib/portal/pricing';

const DURATION_MS = 650;
const easeOut = (t: number) => 1 - (1 - t) ** 3;

/** A dollar amount that counts up or down to its new value instead of jumping. */
export function Money({ value, className }: { value: number; className?: string }) {
  const [shown, setShown] = useState(value);
  const shownRef = useRef(value);

  useEffect(() => {
    const from = shownRef.current;
    if (from === value) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = reduced ? 1 : Math.min(1, (now - start) / DURATION_MS);
      const n = Math.round(from + (value - from) * easeOut(t));
      shownRef.current = n;
      setShown(n);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return <span className={className}>{money(shown)}</span>;
}
