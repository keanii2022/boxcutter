'use client';

// Drag the handle all the way right to send. Enter or Space on the handle does the same for keyboards.
import { useRef } from 'react';
import { haptic } from '@/components/portal/ui';
import s from './Quotes.module.css';
import { useLang } from '@/lib/portal/lang';

/** How far along the track counts as a send. */
const SEND_AT = 0.86;

export function SlideToSend({ label, disabled, onSend }: { label: string; disabled?: boolean; onSend: () => void }) {
  const { tx } = useLang();
  const track = useRef<HTMLDivElement>(null);
  const handle = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ x: number; max: number; dx: number } | null>(null);

  const paint = (dx: number, max: number, animate: boolean) => {
    const t = track.current;
    const h = handle.current;
    if (!t || !h) return;
    t.style.setProperty('--slide', String(max ? dx / max : 0));
    t.dataset.dragging = String(!animate);
    h.style.transform = `translateX(${dx}px)`;
  };

  const finish = () => {
    const max = (track.current?.clientWidth ?? 0) - (handle.current?.offsetWidth ?? 0) - 8;
    paint(max, max, true);
    haptic(22);
    onSend();
  };

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled || !track.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const max = track.current.clientWidth - e.currentTarget.offsetWidth - 8;
    drag.current = { x: e.clientX, max, dx: 0 };
    haptic(6);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    d.dx = Math.max(0, Math.min(d.max, e.clientX - d.x));
    paint(d.dx, d.max, false);
  };
  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.dx >= d.max * SEND_AT) finish();
    else paint(0, d.max, true);
  };

  return (
    <div ref={track} className={s.slideTrack} data-disabled={disabled}>
      <span className={s.slideFill} aria-hidden="true" />
      <span className={s.slideLabel}>{label}</span>
      <button
        ref={handle}
        type="button"
        className={s.slideHandle}
        aria-label={tx(`${label}. Press Enter to send.`, `${label}. Presiona Enter para enviar.`)}
        disabled={disabled}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); finish(); } }}
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 12h13M13 6l6 6-6 6" />
        </svg>
      </button>
    </div>
  );
}
