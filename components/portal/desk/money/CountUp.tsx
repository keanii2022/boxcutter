'use client';

import { useEffect, useRef } from 'react';

/** Counts from 0 (or the last shown value) to `value` after `delay`. Writes the DOM directly, no re-render per frame. */
export function CountUp({ value, format, ms = 1400, delay = 0, className }: { value: number; format: (n: number) => string; ms?: number; delay?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const from = shown.current;
    if (from === value || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      shown.current = value;
      el.textContent = format(value);
      return;
    }
    el.textContent = format(from);
    let frame = 0;
    let start = 0;
    const tick = (now: number) => {
      start ||= now;
      const t = Math.min((now - start) / ms, 1);
      const eased = 1 - (1 - t) ** 3;
      shown.current = from + (value - from) * eased;
      el.textContent = format(Math.round(shown.current));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    const wait = setTimeout(() => { frame = requestAnimationFrame(tick); }, delay);
    return () => { clearTimeout(wait); cancelAnimationFrame(frame); };
  }, [value, format, ms, delay]);

  return <span ref={ref} className={className} />;
}
