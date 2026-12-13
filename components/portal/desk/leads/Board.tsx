'use client';

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { haptic, timeLabel, useToast } from '@/components/portal/ui';
import type { Lead, LeadStatus } from '@/lib/portal/types';
import { clockWord, dayWord, useLeadActions, walkthroughSlots } from './leadLogic';
import { StatusPill } from './LeadBits';
import { useLang } from '@/lib/portal/lang';
import s from './leads.module.css';

type Col = 'new' | 'called' | 'walkthrough' | 'booked' | 'won';

const COLS: { id: Col; title: string; es: string }[] = [
  { id: 'new', title: 'New', es: 'Nuevos' },
  { id: 'called', title: 'Called', es: 'Llamados' },
  { id: 'walkthrough', title: 'Walkthrough', es: 'Visita' },
  { id: 'booked', title: 'Booked', es: 'Reservados' },
  { id: 'won', title: 'Won', es: 'Ganados' },
];

const colOf = (status: LeadStatus): Col | null =>
  status === 'not-interested' ? null : status === 'voicemail' || status === 'no-answer' ? 'called' : status;

const HOLD_MS = 220;
const EDGE_PX = 48;

interface Drag {
  lead: Lead;
  el: HTMLElement;
  pointerId: number;
  x: number;
  y: number;
  scroll0: number;
  lastX: number;
  lastY: number;
  active: boolean;
  timer?: ReturnType<typeof setTimeout>;
  raf?: number;
}

/** New -> Won board. Swipe across the columns; press and hold a card to pick it up and drop it in another column. */
export function Board({ leads, onOpen }: { leads: Lead[]; onOpen: (lead: Lead) => void }) {
  const { setStatus, bookWalkthrough, restore } = useLeadActions();
  const toast = useToast();
  const { tx } = useLang();
  const boardRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const suppressClick = useRef(false);
  const [lifted, setLifted] = useState<string | null>(null);
  const [over, setOver] = useState<Col | null>(null);
  const [justWon, setJustWon] = useState<string | null>(null);

  // While a card is held, stop the page and the board from scrolling under the finger. Needs a non-passive listener.
  useEffect(() => {
    const block = (e: TouchEvent) => { if (drag.current?.active) e.preventDefault(); };
    window.addEventListener('touchmove', block, { passive: false });
    return () => window.removeEventListener('touchmove', block);
  }, []);

  // The held card sits under the finger, so look past it to whatever column is beneath.
  const colUnder = (x: number, y: number) => {
    const card = drag.current?.el;
    const below = document.elementsFromPoint(x, y).find((el) => !card?.contains(el));
    const hit = below?.closest<HTMLElement>('[data-col]');
    return (hit?.dataset.col as Col | undefined) ?? null;
  };

  const place = () => {
    const d = drag.current;
    const board = boardRef.current;
    if (!d || !board) return;
    const dx = d.lastX - d.x + (board.scrollLeft - d.scroll0);
    d.el.style.transform = `translate(${dx}px, ${d.lastY - d.y}px)`;
  };

  // Near an edge, the board slides so a card can travel to columns that are off screen.
  const edgeScroll = () => {
    const d = drag.current;
    const board = boardRef.current;
    if (!d?.active || !board) return;
    const { left, right } = board.getBoundingClientRect();
    const step = d.lastX < left + EDGE_PX ? -9 : d.lastX > right - EDGE_PX ? 9 : 0;
    if (step) { board.scrollLeft += step; place(); }
    d.raf = requestAnimationFrame(edgeScroll);
  };

  const pickUp = () => {
    const d = drag.current;
    if (!d) return;
    d.active = true;
    suppressClick.current = true;
    d.el.setPointerCapture(d.pointerId);
    setLifted(d.lead.id);
    setOver(colOf(d.lead.status));
    haptic(16);
    d.raf = requestAnimationFrame(edgeScroll);
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLButtonElement>, lead: Lead) => {
    if (e.button !== 0) return;
    suppressClick.current = false;
    drag.current = {
      lead, el: e.currentTarget, pointerId: e.pointerId, x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY,
      scroll0: boardRef.current?.scrollLeft ?? 0, active: false,
    };
    if (e.pointerType !== 'mouse') drag.current.timer = setTimeout(pickUp, HOLD_MS);
  };

  const onPointerMove = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointerId) return;
    d.lastX = e.clientX;
    d.lastY = e.clientY;
    const moved = Math.hypot(e.clientX - d.x, e.clientY - d.y);
    if (!d.active) {
      // Moving before the hold finishes means a swipe across the board, not a pick-up. A mouse picks up on drag.
      if (moved > 8) {
        clearTimeout(d.timer);
        if (e.pointerType === 'mouse') pickUp();
        else drag.current = null;
      }
      return;
    }
    place();
    const col = colUnder(e.clientX, e.clientY);
    setOver((prev) => (prev === col ? prev : col));
  };

  const drop = (to: Col, lead: Lead) => {
    if (to === colOf(lead.status)) return;
    if (to === 'walkthrough') {
      const when = walkthroughSlots()[0];
      const result = bookWalkthrough(lead, when);
      toast(tx(`Walkthrough ${dayWord(when)}. Confirm is in Needs you.`, `Visita ${dayWord(when)}. La confirmación está en Te necesita.`), { label: tx('Undo', 'Deshacer'), run: () => restore(result.before, result.draftId) });
      return;
    }
    const result = setStatus(lead, to);
    if (to === 'won') { setJustWon(lead.id); haptic(30); setTimeout(() => setJustWon(null), 1500); }
    toast(`${result.line}.`, { label: tx('Undo', 'Deshacer'), run: () => restore(result.before) });
  };

  const onPointerEnd = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointerId) return;
    clearTimeout(d.timer);
    if (d.raf) cancelAnimationFrame(d.raf);
    const to = d.active && e.type !== 'pointercancel' ? colUnder(e.clientX, e.clientY) : null;
    drag.current = null;
    if (!d.active) return;
    d.el.style.transform = '';
    setLifted(null);
    setOver(null);
    if (to) drop(to, d.lead);
  };

  const byCol = (col: Col) => leads.filter((l) => colOf(l.status) === col);

  return (
    <>
      <p className={s.boardTip}>{tx('Swipe across. Press and hold a card to move it.', 'Desliza para ver más. Mantén presionada una tarjeta para moverla.')}</p>
      <div ref={boardRef} className={s.board} data-dragging={lifted !== null}>
        {COLS.map((col) => {
          const items = byCol(col.id);
          return (
            <section key={col.id} className={s.col} data-col={col.id} data-over={lifted !== null && over === col.id} aria-label={tx(col.title, col.es)}>
              <div className={s.colHead}>
                <h2 className={s.colTitle}>{tx(col.title, col.es)}</h2>
                <span className={s.colCount}>{items.length}</span>
              </div>
              {items.length === 0 && <p className={s.colEmpty}>{lifted ? tx('Drop here', 'Suelta aquí') : tx('Nothing yet', 'Nada todavía')}</p>}
              {items.map((lead, i) => (
                <button
                  key={lead.id}
                  type="button"
                  className={s.bCard}
                  data-lifted={lifted === lead.id}
                  data-won={justWon === lead.id}
                  style={{ '--i': i } as CSSProperties}
                  aria-label={tx(`${lead.business}, ${lead.name}. Open the call script`, `${lead.business}, ${lead.name}. Abrir el guion de llamada`)}
                  onPointerDown={(e) => onPointerDown(e, lead)}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerEnd}
                  onPointerCancel={onPointerEnd}
                  onContextMenu={(e) => e.preventDefault()}
                  onClick={() => { if (suppressClick.current) { suppressClick.current = false; return; } haptic(); onOpen(lead); }}
                >
                  <span className={s.bBiz}>{lead.business}</span>
                  <span className={s.bName}>{lead.name}</span>
                  <span className={s.bFoot}>
                    <StatusPill lead={lead} />
                    <span className={s.bWhen}>
                      {lead.status === 'walkthrough' && lead.callBackOn ? `${dayWord(lead.callBackOn)} ${clockWord(lead.callBackOn)}` : lead.statusAt ? timeLabel(lead.statusAt) : `${lead.distanceMi} mi`}
                    </span>
                  </span>
                </button>
              ))}
            </section>
          );
        })}
      </div>
    </>
  );
}
