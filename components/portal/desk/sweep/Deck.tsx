'use client';

// Beat 4: the people Jack found, dealt as a stack. Drag right to keep, left to skip; buttons do the same; undo puts one back.
import { useRef, useState } from 'react';
import { Icon } from '@/components/portal/Icon';
import { haptic } from '@/components/portal/ui';
import { accountInfo } from '@/lib/portal/catalog';
import { money } from '@/lib/portal/pricing';
import type { AccountId, Customer } from '@/lib/portal/types';
import { agoWords, customerTag, initials } from './words';
import { useLang } from '@/lib/portal/lang';
import s from './sweep.module.css';

type Person = Omit<Customer, 'kept'>;
const FLY_MS = 340;
const DECIDE_PX = 96;

interface Props {
  people: Person[];
  /** The apps this sweep read; a card only shows those. */
  sources: AccountId[];
  total: number;
  reduced: boolean;
  onDecide: (id: string, keep: boolean) => void;
  onUndo: (id: string) => void;
  onKeepRest: () => void;
}

export function Deck({ people, sources, total, reduced, onDecide, onUndo, onKeepRest }: Props) {
  const { tx } = useLang();
  const [history, setHistory] = useState<{ id: string; keep: boolean }[]>([]);
  const [returning, setReturning] = useState<{ id: string; keep: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; dx: number; dy: number; t: number; vx: number } | null>(null);

  const top = people[0];
  const done = total - people.length;

  const paint = (el: HTMLElement, dx: number, dy: number) => {
    el.style.transform = `translate(${dx}px, ${dy * 0.35}px) rotate(${dx / 16}deg)`;
    el.style.setProperty('--keep', String(Math.max(0, Math.min(1, dx / DECIDE_PX))));
    el.style.setProperty('--skip', String(Math.max(0, Math.min(1, -dx / DECIDE_PX))));
  };

  const fly = (keep: boolean, from?: { dx: number; dy: number }) => {
    const el = topRef.current;
    if (!el || !top || busy) return;
    setBusy(true);
    haptic(keep ? 18 : 10);
    const dx = from?.dx ?? 0;
    const dy = from?.dy ?? 0;
    el.style.setProperty(keep ? '--keep' : '--skip', '1');
    el.style.transition = reduced ? `opacity ${FLY_MS}ms ease` : `transform ${FLY_MS}ms cubic-bezier(0.3, 0.6, 0.4, 1), opacity ${FLY_MS}ms ease`;
    if (reduced) el.style.opacity = '0';
    else el.style.transform = `translate(${(keep ? 1 : -1) * (window.innerWidth * 0.9 + 160)}px, ${dy * 0.35 + 50}px) rotate(${(keep ? 1 : -1) * 26 + dx / 40}deg)`;
    setTimeout(() => {
      setHistory((h) => [...h, { id: top.id, keep }]);
      setReturning(null);
      onDecide(top.id, keep);
      setBusy(false);
    }, FLY_MS - 20);
  };

  const undo = () => {
    const last = history[history.length - 1];
    if (!last || busy) return;
    haptic(8);
    setHistory((h) => h.slice(0, -1));
    setReturning(last);
    onUndo(last.id);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (busy) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.style.transition = 'none';
    drag.current = { x: e.clientX, y: e.clientY, dx: 0, dy: 0, t: performance.now(), vx: 0 };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const now = performance.now();
    const dx = e.clientX - d.x;
    d.vx = (dx - d.dx) / Math.max(1, now - d.t);
    d.t = now;
    d.dx = dx;
    d.dy = e.clientY - d.y;
    paint(e.currentTarget, d.dx, d.dy);
  };
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const el = e.currentTarget;
    if (d.dx > DECIDE_PX || (d.vx > 0.5 && d.dx > 24)) return fly(true, d);
    if (d.dx < -DECIDE_PX || (d.vx < -0.5 && d.dx < -24)) return fly(false, d);
    // Not far enough: spring back to the middle.
    el.style.transition = 'transform 460ms cubic-bezier(0.32, 1.4, 0.44, 1)';
    paint(el, 0, 0);
  };

  return (
    <div className={s.deckWrap}>
      <div className={s.deckMeta}>
        <span className={s.deckCount}>{tx(`${Math.min(done + 1, total)} of ${total}`, `${Math.min(done + 1, total)} de ${total}`)}</span>
        <button type="button" className={s.undo} disabled={!history.length || busy} onClick={undo} aria-label={tx('Undo last swipe', 'Deshacer el último')}>
          <Icon name="undo" size={16} />{tx('Undo', 'Deshacer')}
        </button>
      </div>

      <div className={s.deck} data-reduced={reduced}>
        {people.slice(0, 3).map((p, i) => {
          const isTop = i === 0;
          const back = returning?.id === p.id;
          return (
            <div
              key={p.id}
              ref={isTop ? topRef : undefined}
              className={s.card}
              data-depth={i}
              data-return={back ? (returning.keep ? 'keep' : 'skip') : undefined}
              style={{ zIndex: 3 - i, animationDelay: back ? '0ms' : `${i * 90}ms` }}
              aria-hidden={!isTop}
              onPointerDown={isTop ? onPointerDown : undefined}
              onPointerMove={isTop ? onPointerMove : undefined}
              onPointerUp={isTop ? onPointerUp : undefined}
              onPointerCancel={isTop ? onPointerUp : undefined}
            >
              <PersonCard person={p} sources={sources} />
            </div>
          );
        })}
      </div>

      <div className={s.deckButtons}>
        <button type="button" className={s.swipeBtn} data-kind="skip" disabled={!top || busy} onClick={() => fly(false)} aria-label={top ? tx(`Skip ${top.name}`, `Saltar a ${top.name}`) : tx('Skip', 'Saltar')}>
          <Icon name="x" size={26} stroke={2.2} />
        </button>
        <button type="button" className={s.swipeBtn} data-kind="keep" disabled={!top || busy} onClick={() => fly(true)} aria-label={top ? tx(`Keep ${top.name}`, `Guardar a ${top.name}`) : tx('Keep', 'Guardar')}>
          <Icon name="check" size={28} stroke={2.4} />
        </button>
      </div>
      <button type="button" className={s.keepRest} onClick={() => { haptic(14); onKeepRest(); }} disabled={busy}>
        {tx('Keep all the rest', 'Guardar a todos los demás')}
      </button>
    </div>
  );
}

function PersonCard({ person, sources }: { person: Person; sources: AccountId[] }) {
  const { tx } = useLang();
  const tag = customerTag(person);
  return (
    <article className={s.person}>
      <span className={s.stamp} data-kind="keep" aria-hidden="true">{tx('Keep', 'Guardar')}</span>
      <span className={s.stamp} data-kind="skip" aria-hidden="true">{tx('Skip', 'Saltar')}</span>
      <header className={s.personHead}>
        <span className={s.avatar} aria-hidden="true">{initials(person.name)}</span>
        <span className={s.personName}>
          <strong>{person.name}</strong>
          {person.address ? <span>{person.address}</span> : person.mailSeen && person.email && <span>{person.email}</span>}
        </span>
      </header>
      <span className={s.tag} data-tone={tag.tone}>{tag.text}</span>
      {person.note && <p className={s.note}>{person.note}</p>}
      <dl className={s.facts}>
        {person.mailSeen
          ? <div><dt>{tx('Last email', 'Último correo')}</dt><dd>{agoWords(person.mailSeen.lastAt)}</dd></div>
          : <div><dt>{tx('Last job', 'Último trabajo')}</dt><dd>{agoWords(person.lastJob)}</dd></div>}
        {person.avgTicket != null && <div><dt>{tx('Usually', 'Normalmente')}</dt><dd>{money(person.avgTicket)}</dd></div>}
        {person.totalSpent != null && <div><dt>{tx('In all', 'En total')}</dt><dd>{money(person.totalSpent)}</dd></div>}
      </dl>
      <div className={s.seen}>
        <span className={s.seenLabel}>{tx('Found in', 'Encontrado en')}</span>
        {person.sources.filter((id) => sources.includes(id)).map((id) => (
          <span key={id} className={s.seenChip}><Icon name={accountInfo(id).icon} size={13} />{accountInfo(id).label}</span>
        ))}
      </div>
    </article>
  );
}
