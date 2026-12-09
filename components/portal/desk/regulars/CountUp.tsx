'use client';

import { useEffect, useRef } from 'react';

/** A number that counts from where it was to where it is. Writes the DOM directly, no re-render per frame. */
export function CountUp({ value, format, ms = 900, className }: { value: number; format: (n: number) => string; ms?: number; className?: string }) {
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
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min((now - start) / ms, 1);
      const eased = 1 - (1 - t) ** 3;
      shown.current = from + (value - from) * eased;
      el.textContent = format(shown.current);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, format, ms]);

  return <span ref={ref} className={className} />;
}
