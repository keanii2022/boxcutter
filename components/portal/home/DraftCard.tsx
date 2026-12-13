'use client';

import { useEffect, useRef, useState } from 'react';
import { accountInfo } from '@/lib/portal/catalog';
import { getLang, useLang, type Lang } from '@/lib/portal/lang';
import type { Draft, DraftKind, IconName } from '@/lib/portal/types';
import { Icon } from '../Icon';
import { haptic } from '../ui';
import styles from './DraftCard.module.css';

export type DraftAction = 'approve' | 'skip';

const KIND_LABEL: Record<DraftKind, [en: string, es: string]> = {
  email: ['Email', 'Correo'], text: ['Text', 'Texto'], post: ['Post', 'Publicación'],
  'review-reply': ['Review reply', 'Respuesta a reseña'], 'follow-up': ['Follow-up', 'Seguimiento'], dm: ['Message', 'Mensaje'],
};

export const kindLabel = (kind: DraftKind, lang: Lang = getLang()) => KIND_LABEL[kind][lang === 'es' ? 1 : 0];
const KIND_ICON: Record<DraftKind, IconName> = {
  email: 'mail', text: 'message', post: 'megaphone', 'review-reply': 'star', 'follow-up': 'repeat', dm: 'instagram',
};

// Past this many pixels a released swipe counts; below it the card springs back.
const SWIPE_AT = 96;
// Moves smaller than this are still a tap, so the buttons inside keep working.
const DRAG_START = 8;

export function DraftCard({ draft, leaving, onAct, onEdit }: {
  draft: Draft;
  leaving?: DraftAction;
  onAct: (action: DraftAction) => void;
  onEdit: () => void;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLParagraphElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; dx: number; on: boolean; past: boolean; dead: boolean } | null>(null);
  const [expanded, setExpanded] = useState(false);
  const { tx, lang } = useLang();
  const [clamped, setClamped] = useState(false);

  // Only offer "Show all" when the text really runs past four lines.
  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setClamped(el.scrollHeight > el.clientHeight + 1));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // An Undo mid-animation brings the card back; clear what the swipe left behind.
  useEffect(() => {
    if (!leaving) setDrag(0);
  }, [leaving]);

  function setDrag(dx: number) {
    const card = cardRef.current;
    const slot = slotRef.current;
    if (!card || !slot) return;
    card.style.transform = dx ? `translateX(${dx}px) rotate(${dx / 22}deg)` : '';
    slot.style.setProperty('--reveal', String(Math.min(Math.abs(dx) / SWIPE_AT, 1)));
    slot.dataset.dir = dx < 0 ? 'skip' : '';
  }

  const onPointerDown = (e: React.PointerEvent) => {
    if (leaving || e.button !== 0) return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, on: false, past: false, dead: false };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.dead || e.pointerId !== d.id) return;
    const raw = e.clientX - d.x;
    // Swipe left skips. Sending is always a deliberate tap on Approve, so a right drag only stretches a little.
    const dx = Math.min(raw, raw * 0.15);
    const dy = e.clientY - d.y;
    if (!d.on) {
      if (Math.abs(raw) < DRAG_START && Math.abs(dy) < DRAG_START) return;
      // A mostly vertical move is the page scrolling, not a swipe.
      if (Math.abs(dy) > Math.abs(raw)) { d.dead = true; return; }
      d.on = true;
      cardRef.current?.setPointerCapture(e.pointerId);
      cardRef.current?.setAttribute('data-dragging', 'true');
    }
    d.dx = dx;
    const past = dx <= -SWIPE_AT;
    if (past !== d.past) { d.past = past; haptic(past ? 12 : 6); }
    slotRef.current?.setAttribute('data-past', String(past));
    setDrag(dx);
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d || !d.on || e.pointerId !== d.id) return;
    cardRef.current?.removeAttribute('data-dragging');
    slotRef.current?.setAttribute('data-past', 'false');
    // Swallow the click that follows a drag so it can't press a button underneath the finger.
    const swallow = (ev: MouseEvent) => ev.stopPropagation();
    window.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 0);
    if (d.dx <= -SWIPE_AT) {
      // Hand the transform back to the stylesheet so the fly-out continues from where the finger let go.
      if (cardRef.current) cardRef.current.style.transform = '';
      onAct('skip');
    } else setDrag(0);
  };

  const channel = accountInfo(draft.channel).label;
  const kind = kindLabel(draft.kind, lang);

  return (
    <div ref={slotRef} className={styles.slot} data-leaving={leaving ?? 'false'}>
      <div className={styles.slotInner}>
        <div className={styles.reveal} aria-hidden="true">
          <span className={styles.revealApprove}><Icon name="check" size={22} stroke={2.4} />{tx('Approve', 'Aprobar')}</span>
          <span className={styles.revealSkip}>{tx('Skip', 'Omitir')}<Icon name="x" size={22} stroke={2.2} /></span>
        </div>
        <article
          ref={cardRef}
          className={styles.card}
          aria-label={tx(`${kind} to ${draft.to}`, `${kind} para ${draft.to}`)}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <header className={styles.head}>
            <span className={styles.kindIcon}><Icon name={KIND_ICON[draft.kind]} size={19} /></span>
            <span className={styles.who}>
              <span className={styles.to}>{draft.to}</span>
              <span className={styles.channel}>{kind} · {channel}</span>
            </span>
          </header>

          {draft.cold && <span className={`p-badge ${styles.cold}`}>{tx('First time messaging them, so it waits for you', 'Es la primera vez que les escribes, así que espera por ti')}</span>}

          <p className={styles.why}>{draft.why}</p>

          <div className={styles.message}>
            {draft.subject && <p className={styles.subject}>{draft.subject}</p>}
            <p ref={bodyRef} className={styles.body} data-expanded={expanded}>{draft.body}</p>
            {(clamped || expanded) && (
              <button type="button" className={styles.more} onClick={() => { haptic(); setExpanded(!expanded); }}>
                {expanded ? tx('Show less', 'Ver menos') : tx('Show all', 'Ver todo')}
              </button>
            )}
          </div>

          <div className={styles.actions}>
            <button type="button" className="p-btn p-btn--secondary" onClick={() => { haptic(); onAct('skip'); }}>{tx('Skip', 'Omitir')}</button>
            <button type="button" className="p-btn p-btn--primary" onClick={() => { haptic(10); onAct('approve'); }}>
              <Icon name="check" size={19} stroke={2.2} />{tx('Approve', 'Aprobar')}
            </button>
          </div>
          <button type="button" className={styles.edit} onClick={() => { haptic(); onEdit(); }}>
            <Icon name="edit" size={16} />{tx('Edit', 'Editar')}
          </button>
        </article>
      </div>
    </div>
  );
}
