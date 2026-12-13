'use client';

// The draft quote as a paper receipt: lines print in one at a time from the slot, the total counts up,
// tap a line to change it, swipe it left to remove it.
import { useEffect, useRef, useState } from 'react';
import { haptic } from '@/components/portal/ui';
import { money } from '@/lib/portal/pricing';
import { usePortal } from '@/lib/portal/store';
import type { LineItem } from '@/lib/portal/types';
import { useLang } from '@/lib/portal/lang';
import { prefersReducedMotion, quoteTotal, signedMoney } from './quoteMath';
import s from './Quotes.module.css';

const PRINT_EVERY_MS = 430;
const SWIPE_DELETE_PX = 90;

export interface Draft {
  id: string;
  number: number;
  spoken: string;
  items: LineItem[];
  customerName: string;
  customerId?: string;
  when?: string;
}

function useCountUp(value: number) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const from = shown.current;
    if (prefersReducedMotion() || from === value) {
      shown.current = value;
      el.textContent = money(value);
      return;
    }
    const start = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / 650);
      const eased = 1 - (1 - p) ** 3;
      shown.current = Math.round(from + (value - from) * eased);
      el.textContent = money(shown.current);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return ref;
}

function Line({ item, editing, onTap, onChange, onDelete }: {
  item: LineItem;
  editing: boolean;
  onTap: () => void;
  onChange: (item: LineItem) => void;
  onDelete: () => void;
}) {
  const { tx } = useLang();
  const slide = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; dx: number; swiping: boolean } | null>(null);
  const swiped = useRef(false);

  const onPointerDown = (e: React.PointerEvent) => {
    drag.current = { x: e.clientX, y: e.clientY, dx: 0, swiping: false };
    swiped.current = false;
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    const el = slide.current;
    if (!d || !el) return;
    const dx = e.clientX - d.x;
    if (!d.swiping) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - d.y)) return;
      d.swiping = true;
      el.setPointerCapture(e.pointerId);
      el.style.transition = 'none';
    }
    d.dx = Math.min(0, dx);
    el.style.transform = `translateX(${d.dx}px)`;
  };
  const onPointerUp = () => {
    const d = drag.current;
    const el = slide.current;
    drag.current = null;
    if (!d?.swiping || !el) return;
    swiped.current = true;
    el.style.transition = '';
    if (d.dx < -SWIPE_DELETE_PX) {
      haptic(14);
      el.style.transform = 'translateX(-110%)';
      setTimeout(onDelete, 180);
    } else {
      el.style.transform = '';
    }
  };

  const setQty = (qty: number) => { haptic(); onChange({ ...item, qty: Math.max(1, Math.min(20, qty)) }); };

  return (
    <li className={s.line}>
      <div className={s.lineInner}>
        <div className={s.lineBack} aria-hidden="true">{tx('Remove', 'Quitar')}</div>
        <div
          ref={slide}
          className={s.lineSlide}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <button
            type="button"
            className={s.lineMain}
            aria-expanded={editing}
            onClick={() => { if (!swiped.current) { haptic(); onTap(); } }}
          >
            <span className={s.lineQty}>{item.qty}×</span>
            <span className={s.lineLabel}>{item.label}</span>
            <span className={s.lineAmt}>{signedMoney(item.qty * item.price)}</span>
          </button>
          {editing && (
            <div className={s.lineEdit}>
              <div className={s.stepper} role="group" aria-label={tx('How many', 'Cuántos')}>
                <button type="button" aria-label={tx('One fewer', 'Uno menos')} onClick={() => setQty(item.qty - 1)} disabled={item.qty <= 1}>−</button>
                <span aria-live="polite">{item.qty}</span>
                <button type="button" aria-label={tx('One more', 'Uno más')} onClick={() => setQty(item.qty + 1)}>+</button>
              </div>
              <label className={s.priceField}>
                <span>{tx('Each', 'C/u')}</span>
                <span className={s.priceInput}>
                  <span aria-hidden="true">{item.price < 0 ? '−$' : '$'}</span>
                  <input
                    inputMode="numeric"
                    aria-label={tx(`Price for ${item.label}`, `Precio de ${item.label}`)}
                    value={Math.abs(item.price)}
                    onChange={(e) => {
                      const n = Number(e.target.value.replace(/\D/g, '').slice(0, 5)) || 0;
                      onChange({ ...item, price: item.price < 0 ? -n : n });
                    }}
                  />
                </span>
              </label>
              <button type="button" className={s.lineRemove} onClick={() => { haptic(14); onDelete(); }}>{tx('Remove', 'Quitar')}</button>
            </div>
          )}
        </div>
      </div>
    </li>
  );
}

export function Receipt({ draft, sending, onItems, onName }: {
  draft: Draft;
  sending: boolean;
  onItems: (items: LineItem[], removed?: { item: LineItem; index: number }) => void;
  onName: (name: string) => void;
}) {
  const { state } = usePortal();
  const { tx, locale } = useLang();
  const [printed, setPrinted] = useState(() => (prefersReducedMotion() ? draft.items.length : 0));
  const [editing, setEditing] = useState<string | null>(null);
  const paper = useRef<HTMLDivElement>(null);
  const done = printed >= draft.items.length;
  // Once printing finishes, edits and undos show at once instead of printing again.
  const [finished, setFinished] = useState(done);
  if (done && !finished) setFinished(true);
  const visible = finished ? draft.items : draft.items.slice(0, printed);
  const total = finished ? quoteTotal(draft.items) : 0;
  const totalRef = useCountUp(total);

  useEffect(() => {
    if (finished) return;
    const t = setTimeout(() => {
      setPrinted((p) => p + 1);
      haptic(4);
      paper.current?.animate(
        [{ transform: 'translate(0, -3px)' }, { transform: 'translate(0.8px, 1px)' }, { transform: 'translate(-0.6px, 0)' }, { transform: 'none' }],
        { duration: 180, easing: 'ease-out' },
      );
    }, printed === 0 ? 520 : PRINT_EVERY_MS);
    return () => clearTimeout(t);
  }, [printed, finished]);

  const date = new Date().toLocaleDateString(locale, { month: 'short', day: 'numeric', year: 'numeric' });

  return (
    <div className={s.printer} data-sending={sending}>
      <div className={s.slot} aria-hidden="true" />
      <div className={s.paperClip}>
        <div ref={paper} className={s.paper}>
          <p className={s.paperShop}>{state.user?.business || 'Bright Paws Mobile Grooming'}</p>
          <p className={s.paperMeta}>{tx('Quote', 'Cotización')} #{draft.number} · {date}</p>
          <label className={s.paperTo}>
            <span>{tx('For', 'Para')}</span>
            <input value={draft.customerName} placeholder={tx('Who’s it for?', '¿Para quién es?')} aria-label={tx('Customer name', 'Nombre del cliente')} onChange={(e) => onName(e.target.value)} />
          </label>
          {draft.when && <p className={s.paperWhen}>{tx(`Booked for ${draft.when}`, `Reservado: ${draft.when}`)}</p>}
          <hr className={s.paperRule} />
          <ul className={s.lines} aria-label={tx('Line items', 'Conceptos')}>
            {visible.map((item, index) => (
              <Line
                key={item.id}
                item={item}
                editing={editing === item.id}
                onTap={() => setEditing((id) => (id === item.id ? null : item.id))}
                onChange={(next) => onItems(draft.items.map((i) => (i.id === next.id ? next : i)))}
                onDelete={() => onItems(draft.items.filter((i) => i.id !== item.id), { item, index })}
              />
            ))}
          </ul>
          {finished && (
            <div className={s.totalRow}>
              <hr className={s.paperRule} />
              <div className={s.total}>
                <span>Total</span>
                <span ref={totalRef} className={s.totalAmt} aria-live="polite">{money(0)}</span>
              </div>
              <p className={s.paperFoot}>{draft.items.length
                  ? tx('Tap a line to change it. Swipe left to remove.', 'Toca una línea para cambiarla. Desliza a la izquierda para quitarla.')
                  : tx('No lines left. Start over below.', 'No quedan líneas. Empieza de nuevo abajo.')}</p>
            </div>
          )}
        </div>
      </div>
      <div className={s.envelope} aria-hidden="true">
        <span className={s.envelopeFlap} />
      </div>
    </div>
  );
}
