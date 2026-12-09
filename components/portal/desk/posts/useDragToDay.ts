'use client';

// Drag the post card onto a day. Touch needs a short press-and-hold first so a normal swipe still scrolls the page;
// a mouse drags right away. The ghost card is moved with direct style writes, never React state per frame.
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { haptic } from '@/components/portal/ui';

const HOLD_MS = 220;
const SLOP_PX = 8;
/** Where the finger holds the ghost card: just under its photo, so the day under the finger stays visible (matches its CSS transform-origin). */
const GRIP_X = 42;
const GRIP_Y = 100;
const GHOST_SIZE = 0.3;
const EDGE_PX = 120;

interface Options {
  source: RefObject<HTMLElement | null>;
  slots: RefObject<Map<string, HTMLElement>>;
  canDrop: (day: string) => boolean;
  onDrop: (day: string) => void;
}

export function useDragToDay({ source, slots, canDrop, onDrop }: Options) {
  /** Attach to the floating copy of the card that follows the finger. */
  const ghost = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const [over, setOver] = useState<string | null>(null);
  const live = useRef({ dragging: false, over: null as string | null, startX: 0, startY: 0, offX: 0, offY: 0, hold: 0 as ReturnType<typeof setTimeout> | 0, id: -1 });
  const latest = useRef({ canDrop, onDrop });
  useEffect(() => { latest.current = { canDrop, onDrop }; });

  // While a drag is live, stop the page from scrolling under the finger (needs a non-passive listener).
  useEffect(() => {
    const el = source.current;
    if (!el) return;
    const block = (e: TouchEvent) => { if (live.current.dragging) e.preventDefault(); };
    el.addEventListener('touchmove', block, { passive: false });
    return () => el.removeEventListener('touchmove', block);
  }, [source]);

  useEffect(() => () => { if (live.current.hold) clearTimeout(live.current.hold); }, []);

  const place = (x: number, y: number, scale: number, tilt: number) => {
    const g = ghost.current;
    if (g) g.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${tilt}deg) scale(${scale})`;
  };

  const slotAt = (x: number, y: number) => {
    for (const [day, el] of slots.current) {
      const r = el.getBoundingClientRect();
      if (x >= r.left - 4 && x <= r.right + 4 && y >= r.top - 24 && y <= r.bottom + 12) return day;
    }
    return null;
  };

  const begin = () => {
    const g = ghost.current;
    if (!g) return;
    const m = live.current;
    m.dragging = true;
    // Same grip wherever on the big card the press started.
    m.offX = GRIP_X;
    m.offY = GRIP_Y;
    g.style.transition = 'none';
    place(m.startX - m.offX, m.startY - m.offY, 0.7, 0);
    haptic(14);
    setDragging(true);
    // Next frame: pop up to size with a spring so it reads as picked up.
    requestAnimationFrame(() => {
      g.style.transition = 'transform 260ms var(--p-spring)';
      place(m.startX - m.offX, m.startY - m.offY, 1, -3);
      setTimeout(() => { if (m.dragging) g.style.transition = 'transform 60ms linear'; }, 200);
    });
  };

  const end = (drop: boolean) => {
    const m = live.current;
    if (m.hold) { clearTimeout(m.hold); m.hold = 0; }
    if (!m.dragging) return;
    m.dragging = false;
    const g = ghost.current;
    const day = m.over;
    m.over = null;
    setOver(null);
    const target = drop && day && latest.current.canDrop(day) ? slots.current.get(day) : null;
    if (g) {
      g.style.transition = 'transform 300ms var(--p-smooth), opacity 300ms var(--p-smooth)';
      if (target) {
        const r = target.getBoundingClientRect();
        place(r.left + r.width / 2 - GRIP_X, r.top + r.height / 2 - GRIP_Y, GHOST_SIZE, 0);
        g.style.opacity = '0';
      } else {
        const src = source.current?.getBoundingClientRect();
        if (src) place(src.left + src.width / 2 - GRIP_X, src.top + src.height / 2 - GRIP_Y, 0.6, 0);
        g.style.opacity = '0';
      }
    }
    // Drop after the ghost lands so the day's thumbnail settles in where it disappeared.
    setTimeout(() => {
      if (target && day) latest.current.onDrop(day);
      setDragging(false);
      if (g) g.style.opacity = '';
    }, 300);
  };

  const handlers = {
    onPointerDown: (e: ReactPointerEvent) => {
      if (e.button !== 0) return;
      // Stops a mouse drag from selecting the caption text instead of moving the card.
      if (e.pointerType === 'mouse') e.preventDefault();
      const m = live.current;
      m.startX = e.clientX;
      m.startY = e.clientY;
      m.id = e.pointerId;
      source.current?.setPointerCapture(e.pointerId);
      if (e.pointerType !== 'mouse') m.hold = setTimeout(() => { m.hold = 0; begin(); }, HOLD_MS);
    },
    onPointerMove: (e: ReactPointerEvent) => {
      const m = live.current;
      if (e.pointerId !== m.id) return;
      const moved = Math.hypot(e.clientX - m.startX, e.clientY - m.startY);
      if (!m.dragging) {
        if (m.hold && moved > SLOP_PX) { clearTimeout(m.hold); m.hold = 0; m.id = -1; }
        else if (e.pointerType === 'mouse' && e.buttons === 1 && moved > 4) begin();
        return;
      }
      const maxX = window.innerWidth - (ghost.current?.offsetWidth ?? 0) - 8;
      place(Math.max(8 - m.offX, Math.min(e.clientX - m.offX, maxX)), e.clientY - m.offY, 1, -3);
      // Near the bottom edge (above the tab bar), nudge the page so the week strip comes up under the finger.
      const edge = window.innerHeight - EDGE_PX - e.clientY;
      if (edge < 0) window.scrollBy(0, Math.min(18, -edge / 3));
      const day = slotAt(e.clientX, e.clientY);
      const ok = day && latest.current.canDrop(day) ? day : null;
      if (ok !== m.over) {
        m.over = ok;
        setOver(ok);
        if (ok) haptic(6);
      }
    },
    onPointerUp: () => { end(true); live.current.id = -1; },
    onPointerCancel: () => { end(false); live.current.id = -1; },
  };

  return { dragging, over, handlers, ghost };
}
