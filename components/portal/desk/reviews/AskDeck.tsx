'use client';

import { useEffect, useRef } from 'react';
import { Icon } from '@/components/portal/Icon';
import { haptic } from '@/components/portal/ui';
import { initials } from '../regulars/regularsLogic';
import type { AskItem } from './reviewsLogic';
import { useLang } from '@/lib/portal/lang';
import s from './reviews.module.css';

/** How far a card travels before letting go sends it. */
const THRESHOLD = 110;
/** A quick flick (px per ms) counts even if it's short. */
const FLICK_SPEED = 0.6;
const FLY_MS = 340;
const VISIBLE = 3;

interface Drag { x: number; y: number; dx: number; dy: number; lastX: number; lastT: number; vx: number; armed: boolean }

export function AskDeck({ items, onSend, onSkip }: { items: AskItem[]; onSend: (item: AskItem) => void; onSkip: (item: AskItem) => void }) {
  const { tx } = useLang();
  const topRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const flying = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const top = items[0];

  useEffect(() => () => clearTimeout(timer.current), []);

  const fly = (dir: 1 | -1) => {
    const el = topRef.current;
    if (!el || !top || flying.current) return;
    flying.current = true;
    haptic(dir > 0 ? 18 : 10);
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dy = drag.current?.dy ?? 0;
    drag.current = null;
    el.style.setProperty('--pull', String(dir));
    el.style.transition = reduce ? 'opacity 160ms ease' : `transform ${FLY_MS}ms cubic-bezier(0.2, 0.7, 0.3, 1), opacity ${FLY_MS}ms ease`;
    if (!reduce) el.style.transform = `translate(${dir * (window.innerWidth + 160)}px, ${dy * 0.3 - 30}px) rotate(${dir * 26}deg)`;
    el.style.opacity = '0';
    timer.current = setTimeout(() => {
      flying.current = false;
      (dir > 0 ? onSend : onSkip)(top);
    }, reduce ? 160 : FLY_MS);
  };

  const springBack = () => {
    const el = topRef.current;
    drag.current = null;
    if (!el) return;
    el.style.transition = 'transform 560ms var(--p-spring)';
    el.style.transform = '';
    el.style.setProperty('--pull', '0');
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (flying.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.style.transition = 'none';
    drag.current = { x: e.clientX, y: e.clientY, dx: 0, dy: 0, lastX: e.clientX, lastT: e.timeStamp, vx: 0, armed: false };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    d.dx = e.clientX - d.x;
    d.dy = e.clientY - d.y;
    const dt = e.timeStamp - d.lastT;
    if (dt > 0) d.vx = (e.clientX - d.lastX) / dt;
    d.lastX = e.clientX;
    d.lastT = e.timeStamp;
    const el = e.currentTarget;
    el.style.transform = `translate(${d.dx}px, ${d.dy * 0.3}px) rotate(${d.dx / 16}deg)`;
    el.style.setProperty('--pull', String(Math.max(-1, Math.min(1, d.dx / THRESHOLD))));
    const armed = Math.abs(d.dx) > THRESHOLD;
    if (armed !== d.armed) { d.armed = armed; haptic(6); }
  };

  const onPointerUp = () => {
    const d = drag.current;
    if (!d) return;
    if (d.dx > THRESHOLD || (d.vx > FLICK_SPEED && d.dx > 24)) fly(1);
    else if (d.dx < -THRESHOLD || (d.vx < -FLICK_SPEED && d.dx < -24)) fly(-1);
    else springBack();
  };

  const shown = items.slice(0, VISIBLE);

  return (
    <div className={s.deckWrap}>
      <div className={s.deck}>
        {shown.map((item, depth) => (
          <div
            key={item.key}
            ref={depth === 0 ? topRef : undefined}
            className={s.askCard}
            data-depth={depth}
            style={{ zIndex: VISIBLE - depth } as React.CSSProperties}
            aria-hidden={depth > 0}
            {...(depth === 0 && { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: springBack })}
          >
            <span className={`${s.stamp} ${s.stampSend}`} aria-hidden="true">{tx('Ask', 'Pedir')}</span>
            <span className={`${s.stamp} ${s.stampSkip}`} aria-hidden="true">{tx('Skip', 'Saltar')}</span>
            <div className={s.askWho}>
              <span className={s.avatar}>{initials(item.name)}</span>
              <span className={s.askMain}>
                <span className={s.askName}>{item.name}</span>
                <span className={s.askLine}>{item.line}</span>
              </span>
            </div>
            <p className={s.askBubble}>{item.text}</p>
          </div>
        ))}
      </div>

      <div className={s.deckActions}>
        <button type="button" className={s.skipBtn} aria-label={top ? tx(`Skip ${top.name}`, `Saltar a ${top.name}`) : tx('Skip', 'Saltar')} onClick={() => fly(-1)}>
          <Icon name="x" size={22} />
        </button>
        <button type="button" className={s.sendBtn} onClick={() => fly(1)}>
          <Icon name="send" size={19} />{tx('Send ask', 'Pedir reseña')}
        </button>
      </div>
      <p className={s.deckHint}>{tx('Swipe right to send the ask, left to skip', 'Desliza a la derecha para pedirla, a la izquierda para saltar')}</p>
    </div>
  );
}
