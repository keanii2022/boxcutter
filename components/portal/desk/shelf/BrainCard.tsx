'use client';

// Jack's brain: its own dark card above the tool grid. Only the apps the owner has connected are wired into
// it, each line carrying little sparks toward the brain. Connecting another app adds another wire.
import Image from 'next/image';
import Link from 'next/link';
import { useLayoutEffect, useRef, useState, type CSSProperties, type MouseEventHandler, type PointerEventHandler, type RefObject } from 'react';
import { Icon } from '../../Icon';
import { accountInfo } from '@/lib/portal/catalog';
import { APP_LOGO } from '@/lib/portal/logos';
import { useLang } from '@/lib/portal/lang';
import type { AccountId } from '@/lib/portal/types';
import styles from './BrainCard.module.css';

/** Each app's own color, so the chips read at a glance. */
const APP_COLOR: Record<AccountId, string> = {
  gmail: '#ea4335',
  outlook: '#0a64d6',
  'google-calendar': '#4285f4',
  'iphone-texts': '#34c759',
  square: '#3a3a3a',
  quickbooks: '#2ca01c',
  spreadsheet: '#0f9d58',
  instagram: '#d62976',
  facebook: '#1877f2',
  'google-business': '#34a853',
  stripe: '#635bff',
  shopify: '#5e8e3e',
  yelp: '#d32323',
  website: '#ff8a2a',
};

const SHORT: Partial<Record<AccountId, [en: string, es: string]>> = {
  'google-calendar': ['Calendar', 'Calendario'],
  'google-business': ['Google', 'Google'],
  'iphone-texts': ['Texts', 'Mensajes'],
  spreadsheet: ['Sheet', 'Hoja'],
  website: ['Website', 'Sitio web'],
};

const MAX_CHIPS = 5;

interface Handlers {
  onPointerDown: PointerEventHandler<HTMLAnchorElement>;
  onPointerMove: PointerEventHandler<HTMLAnchorElement>;
  onPointerUp: PointerEventHandler<HTMLAnchorElement>;
  onClick: MouseEventHandler<HTMLAnchorElement>;
}

interface Props {
  connected: AccountId[];
  href: string;
  stageRef: RefObject<HTMLSpanElement | null>;
  showStill: boolean;
  start: boolean;
  firing: boolean;
  fading: boolean;
  handlers: Handlers;
}

type Slot = { kind: 'app'; id: AccountId } | { kind: 'more'; n: number } | { kind: 'add' };

export function BrainCard({ connected, href, stageRef, showStill, start, firing, fading, handlers }: Props) {
  const { tx } = useLang();
  const box = useRef<HTMLElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const apps: Slot[] =
    connected.length > MAX_CHIPS
      ? [...connected.slice(0, MAX_CHIPS - 1).map((id) => ({ kind: 'app' as const, id })), { kind: 'more', n: connected.length - (MAX_CHIPS - 1) }]
      : connected.map((id) => ({ kind: 'app' as const, id }));
  const slots: Slot[] = [...apps, { kind: 'add' }];

  // Alternate left and right, rows spread down each side; wires curve into the brain's middle.
  const { w, h } = size;
  const brainX = w * 0.5;
  const brainY = h * 0.6;
  const left = slots.filter((_, i) => i % 2 === 0).length;
  const right = slots.length - left;
  const placed = slots.map((slot, i) => {
    const side = i % 2 === 0 ? -1 : 1;
    const row = Math.floor(i / 2);
    const rows = side < 0 ? left : right;
    const top = Math.max(h * 0.5, 100);
    const bottom = h - 40;
    const y = rows === 1 ? (top + bottom) / 2 : top + ((bottom - top) * row) / (rows - 1);
    const x = side < 0 ? Math.max(34, w * 0.13) : w - Math.max(34, w * 0.13);
    const x0 = x - side * 22;
    const x1 = brainX + side * w * 0.07;
    const dx = x1 - x0;
    const path = `M ${x0.toFixed(1)} ${y.toFixed(1)} C ${(x0 + dx * 0.55).toFixed(1)} ${y.toFixed(1)}, ${(x1 - dx * 0.45).toFixed(1)} ${brainY.toFixed(1)}, ${x1.toFixed(1)} ${brainY.toFixed(1)}`;
    return { slot, x, y, path, i };
  });

  const names = connected.map((id) => accountInfo(id).label);
  const sub = connected.length === 0 ? tx('Nothing connected yet', 'Nada conectado todavía')
    : connected.length === 1 ? tx('1 app connected', '1 app conectada')
    : tx(`${connected.length} apps connected`, `${connected.length} apps conectadas`);
  const label = tx(
    `Jack’s brain. ${names.length ? `Connected: ${names.join(', ')}.` : 'Nothing connected yet.'}${start ? ' Start here.' : ''}`,
    `El cerebro de Jack. ${names.length ? `Conectado: ${names.join(', ')}.` : 'Nada conectado todavía.'}${start ? ' Empieza aquí.' : ''}`,
  );

  return (
    <section
      ref={box}
      className={styles.card}
      data-start={start ? '' : undefined}
      data-firing={firing ? '' : undefined}
      data-fading={fading ? '' : undefined}
      aria-label={tx('Jack’s brain', 'El cerebro de Jack')}
    >
      <span className={styles.glow} />
      {w > 0 && (
        <svg className={styles.wires} width={w} height={h} aria-hidden="true">
          {placed.map((p) => (
            <path key={p.i} d={p.path} className={p.slot.kind === 'add' ? styles.wireAdd : styles.wire} />
          ))}
        </svg>
      )}
      {w > 0 &&
        placed
          .filter((p) => p.slot.kind !== 'add')
          .flatMap((p) =>
            [0, 1].map((k) => (
              <span
                key={`${p.i}-${k}`}
                className={styles.spark}
                style={{ offsetPath: `path('${p.path}')`, '--d': `${(p.i * 0.37 + k * 1.1) % 2.2}s` } as CSSProperties}
                aria-hidden="true"
              />
            )),
          )}

      <span className={styles.stage} ref={stageRef} />
      <Image src="/portal/models/stills/brain.png" alt="" width={480} height={480} className={`${styles.still} ${showStill ? '' : styles.stillGone}`} priority draggable={false} />

      <Link href={href} className={styles.hit} aria-label={label} onContextMenu={(e) => e.preventDefault()} draggable={false} onPointerCancel={handlers.onPointerUp} onPointerLeave={handlers.onPointerUp} {...handlers} />

      <span className={styles.head}>
        <span className={styles.name}>{tx('Jack’s brain', 'El cerebro de Jack')}</span>
        <span className={styles.sub}>{sub}</span>
      </span>

      {w > 0 &&
        placed.map((p) => {
          const style = { left: p.x, top: p.y, '--i': p.i } as CSSProperties;
          if (p.slot.kind === 'add')
            return (
              <Link key="add" href="/portal/connect" className={`${styles.chip} ${styles.add}`} style={style} aria-label={tx('Connect another app', 'Conectar otra app')}>
                <span className={styles.badge}>
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
                </span>
                <span className={styles.chipName}>{connected.length ? tx('Add', 'Agregar') : tx('Connect', 'Conectar')}</span>
              </Link>
            );
          if (p.slot.kind === 'more')
            return (
              <span key="more" className={styles.chip} style={style} aria-hidden="true">
                <span className={styles.badge} style={{ background: 'rgba(255,255,255,0.12)' }}>+{p.slot.n}</span>
                <span className={styles.chipName}>{tx('more', 'más')}</span>
              </span>
            );
          const info = accountInfo(p.slot.id);
          return (
            <span key={p.slot.id} className={styles.chip} style={style} aria-hidden="true">
              <span className={styles.badge} style={{ background: APP_COLOR[p.slot.id] }}>
                {APP_LOGO[p.slot.id] ? (
                  <svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true"><path d={APP_LOGO[p.slot.id]} /></svg>
                ) : (
                  <Icon name={info.icon} size={17} stroke={2} />
                )}
              </span>
              <span className={styles.chipName}>{SHORT[p.slot.id] ? tx(...SHORT[p.slot.id]!) : info.label}</span>
            </span>
          );
        })}
    </section>
  );
}
