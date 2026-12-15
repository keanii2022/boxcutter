'use client';

// Desk tab: Jack's brain on its own dark card (wired to the apps the owner connected), then his tools as a grid
// of bright named tiles, one 3D object per tile acting out its job. Tap = the object does its thing, then the tool
// opens. Double-tap a tool = the tile flips over to a quick number. Press and drag = the tile and object lean toward your finger. Reduced motion or no WebGL
// keeps the same grid with still renders.
import dynamic from 'next/dynamic';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createRef, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react';
import { useLang } from '@/lib/portal/lang';
import { usePortal } from '@/lib/portal/store';
import { jackRuns, jackSweeps } from '@/lib/portal/access';
import { isPlanApproved } from '@/lib/portal/admin';
import { Icon } from '@/components/portal/Icon';
import { haptic } from '@/components/portal/ui';
import { SHELF_TOOLS, shelfBadges, type ToolId } from './tools';
import { tileBacks } from './backs';
import { sfx, soundOn, setSoundOn } from './sfx';
import { BrainCard } from './BrainCard';
import type { GridHandle } from './GridCanvas';
import styles from './DeskShelf.module.css';

const GridCanvas = dynamic(() => import('./GridCanvas'), { ssr: false, loading: () => null });

type Mode = 'pending' | '3d' | 'still';

const DOUBLE_TAP_MS = 280;
const OPEN_AFTER_MS = 360;
const DRAG_CANCEL_PX = 14;
const FLIPPED_KEY = 'bc-desk-flipped';
const BRAIN = SHELF_TOOLS[0];
const TOOLS = SHELF_TOOLS.slice(1);

function canUse3d() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

export function DeskShelf() {
  const { state } = usePortal();
  return jackRuns(state) ? <JackDesk /> : <OwnDesk approved={isPlanApproved(state)} sweeps={jackSweeps(state)} kept={state.desk.customers.filter((c) => c.kept === true).length} />;
}

// A real owner's desk: the free tools, Jack's real work once a wire is live for them, and one plain line on where Jack stands.
function OwnDesk({ approved, sweeps, kept }: { approved: boolean; sweeps: boolean; kept: number }) {
  const { tx } = useLang();
  return (
    <main className={`p-screen ${styles.desk}`}>
      <div className={styles.head}>
        <div>
          <h1 className="p-title">{tx('Your desk', 'Tu escritorio')}</h1>
          <p className={`p-body-2 ${styles.hint}`}>{tx('Free tools you can use right now.', 'Herramientas gratis que puedes usar ya.')}</p>
        </div>
      </div>
      <FreeTools />
      <h2 className={styles.section}>{tx('Jack', 'Jack')}</h2>
      {sweeps && (
        <>
          <Link href="/portal/sweep" className={styles.freeTool} onClick={() => haptic()}>
            <span className={styles.freeIcon} aria-hidden="true"><Icon name="inbox" size={22} /></span>
            <span className={styles.freeMain}>
              <span className={styles.freeName}>{tx('Read my Gmail', 'Leer mi Gmail')}</span>
              <span className={styles.freeLine}>{tx('Jack finds the people you work with. Read-only, you pick who he keeps.', 'Jack encuentra a la gente con la que trabajas. Solo lectura, tú eliges a quién guarda.')}</span>
            </span>
          </Link>
          <Link href="/portal/desk/regulars" className={styles.freeTool} onClick={() => haptic()}>
            <span className={styles.freeIcon} aria-hidden="true"><Icon name="users" size={22} /></span>
            <span className={styles.freeMain}>
              <span className={styles.freeName}>{tx('Your people', 'Tu gente')}</span>
              <span className={styles.freeLine}>{kept > 0
                ? tx(`${kept} ${kept === 1 ? 'person' : 'people'} you kept from your mail.`, `${kept} ${kept === 1 ? 'persona que guardaste' : 'personas que guardaste'} de tu correo.`)
                : tx('Nobody kept yet. Read your Gmail first.', 'Todavía no guardas a nadie. Primero lee tu Gmail.')}</span>
            </span>
          </Link>
        </>
      )}
      <div className={`p-card ${styles.jackSoon}`}>
        <p className="p-body-2">
          {sweeps
            ? tx('More of Jack’s tools turn on here as each of your accounts goes live.', 'Más herramientas de Jack se activan aquí a medida que cada una de tus cuentas queda lista.')
            : approved
            ? tx('Jack’s tools (leads, quotes, regulars, reviews, posts) turn on here once Keani has connected your accounts with you.', 'Las herramientas de Jack (clientes nuevos, cotizaciones, clientes fijos, reseñas, publicaciones) se activan aquí cuando Keani conecte tus cuentas contigo.')
            : tx('Jack answers your messages, follows up on quotes and brings back regulars. He’s set up with you by Keani, not with a button.', 'Jack contesta tus mensajes, da seguimiento a cotizaciones y trae de vuelta a clientes fijos. Keani lo prepara contigo, no con un botón.')}
        </p>
        <Link href="/portal" className={styles.jackSoonLink} onClick={() => haptic()}>{tx('See where your setup is', 'Ver cómo va tu preparación')}</Link>
      </div>
    </main>
  );
}

function FreeTools() {
  const { tx } = useLang();
  return (
    <>
      <h2 className={styles.section}>{tx('Free tools', 'Herramientas gratis')}</h2>
      {FREE_TOOLS.map((tool) => (
        <Link key={tool.href} href={tool.href} className={styles.freeTool} onClick={() => haptic()}>
          <span className={styles.freeIcon} aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              {tool.paths.map((d) => <path key={d} d={d} />)}
            </svg>
          </span>
          <span className={styles.freeMain}>
            <span className={styles.freeName}>{tx(tool.name, tool.nameEs)}</span>
            <span className={styles.freeLine}>{tx(tool.line, tool.lineEs)}</span>
          </span>
          <span className={styles.freeTag}>{tx('Free', 'Gratis')}</span>
        </Link>
      ))}
    </>
  );
}

function JackDesk() {
  const { state } = usePortal();
  const { tx, lang } = useLang();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('pending');
  const [drawn, setDrawn] = useState(false);
  const [flipped, setFlipped] = useState<ToolId | null>(null);
  const [leaving, setLeaving] = useState<ToolId | null>(null);
  const [sound, setSound] = useState(true);
  const [knowsFlip, setKnowsFlip] = useState(true);
  const [firing, setFiring] = useState(false);
  const handle = useRef<GridHandle | null>(null);
  const tracks = useMemo(() => Object.fromEntries(SHELF_TOOLS.map((t) => [t.id, createRef<HTMLSpanElement>()])) as Record<ToolId, React.RefObject<HTMLSpanElement | null>>, []);
  const lastTap = useRef<{ id: ToolId; at: number } | null>(null);
  const openTimer = useRef<number | undefined>(undefined);
  const pressAt = useRef<{ id: ToolId; x: number; y: number } | null>(null);
  const fireTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    // Decided after mount: the server can't know about WebGL, motion settings, or saved preferences.
    const id = window.requestAnimationFrame(() => {
      setMode(canUse3d() ? '3d' : 'still');
      setSound(soundOn());
      try {
        setKnowsFlip(localStorage.getItem(FLIPPED_KEY) === '1');
      } catch {}
    });
    SHELF_TOOLS.forEach((t) => router.prefetch(t.href));
    return () => {
      window.cancelAnimationFrame(id);
      window.clearTimeout(openTimer.current);
      window.clearTimeout(fireTimer.current);
    };
  }, [router]);

  const badges = useMemo(() => shelfBadges(state), [state]);
  // tileBacks writes its lines with tr(), so a language switch has to rebuild them.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const backs = useMemo(() => tileBacks(state), [state, lang]);
  const connected = useMemo(() => state.connections.filter((c) => c.status === 'connected').map((c) => c.account), [state.connections]);
  const sweep = state.desk.sweep.status;
  const hint =
    (sweep === 'never' ? tx('Start with Jack’s brain.', 'Empieza con el cerebro de Jack.')
      : sweep === 'review' ? tx('Your client list is ready to look over.', 'Tu lista de clientes está lista para revisar.')
      : tx('Tap anything to open it.', 'Toca cualquiera para abrirla.')) +
    // Shown until the owner flips one tile for the first time.
    (knowsFlip ? '' : tx(' Double-tap a tool to flip it.', ' Toca dos veces una herramienta para voltearla.'));

  const onReady = useCallback(() => setDrawn(true), []);

  const open = useCallback(
    (id: ToolId) => {
      setLeaving(id);
      handle.current?.leave(id);
      sfx.open();
      window.setTimeout(() => router.push(SHELF_TOOLS.find((t) => t.id === id)!.href), 260);
    },
    [router],
  );

  const flip = (id: ToolId) => {
    const next = flipped === id ? null : id;
    if (flipped) handle.current?.flip(flipped, false);
    if (next) handle.current?.flip(next, true);
    setFlipped(next);
    sfx.flip();
    haptic(14);
    if (!knowsFlip) {
      setKnowsFlip(true);
      try {
        localStorage.setItem(FLIPPED_KEY, '1');
      } catch {}
    }
  };

  const release = (el: HTMLElement, id: ToolId) => {
    if (!el.hasAttribute('data-pressed')) return;
    el.removeAttribute('data-pressed');
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    handle.current?.press(id, false);
    handle.current?.lean(id, 0, 0);
    handle.current?.kick(700);
    pressAt.current = null;
  };

  const onDown = (id: ToolId) => (e: PointerEvent<HTMLAnchorElement>) => {
    if (leaving || e.button > 0) return;
    const el = e.currentTarget;
    el.setAttribute('data-pressed', '');
    pressAt.current = { id, x: e.clientX, y: e.clientY };
    moveSheen(el, e);
    handle.current?.press(id, true);
    handle.current?.kick(10_000);
    sfx.press();
    haptic(6);
  };

  const onMove = (id: ToolId) => (e: PointerEvent<HTMLAnchorElement>) => {
    const p = pressAt.current;
    if (!p || p.id !== id) return;
    const el = e.currentTarget;
    // A finger that travels is scrolling the page, not pressing the tile.
    if (e.pointerType === 'touch' && Math.hypot(e.clientX - p.x, e.clientY - p.y) > DRAG_CANCEL_PX) return release(el, id);
    const { nx, ny } = moveSheen(el, e);
    el.style.setProperty('--rx', `${(-ny * 7).toFixed(2)}deg`);
    el.style.setProperty('--ry', `${(nx * 7).toFixed(2)}deg`);
    handle.current?.lean(id, nx, ny);
  };

  const onUp = (id: ToolId) => (e: PointerEvent<HTMLAnchorElement>) => release(e.currentTarget, id);

  const onClick = (id: ToolId) => (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    if (leaving) return;
    // Keyboard and screen readers: no double-tap guessing, open straight away.
    if (e.detail === 0) {
      handle.current?.act(id);
      sfx.tool(id);
      return open(id);
    }
    const now = performance.now();
    const prev = lastTap.current;
    // The brain card doesn't flip, so it never waits to see if a second tap is coming.
    const flips = id !== 'brain';
    if (flips && prev && prev.id === id && now - prev.at < DOUBLE_TAP_MS) {
      window.clearTimeout(openTimer.current);
      lastTap.current = null;
      return flip(id);
    }
    lastTap.current = { id, at: now };
    window.clearTimeout(openTimer.current);
    if (flipped !== id) {
      handle.current?.act(id);
      sfx.tool(id);
    }
    if (id === 'brain') {
      setFiring(true);
      window.clearTimeout(fireTimer.current);
      fireTimer.current = window.setTimeout(() => setFiring(false), 1500);
    }
    haptic(10);
    openTimer.current = window.setTimeout(() => open(id), id === 'brain' ? 900 : mode === '3d' ? OPEN_AFTER_MS : DOUBLE_TAP_MS);
  };

  const toggleSound = () => {
    const next = !sound;
    setSound(next);
    setSoundOn(next);
    sfx.toggle(next);
    haptic(8);
  };

  const label = (id: ToolId, name: string) => {
    const n = badges[id] ?? 0;
    return n > 0 ? tx(`${name}, ${n} waiting`, `${name}, ${n} ${n === 1 ? 'pendiente' : 'pendientes'}`) : name;
  };

  return (
    <main className={`p-screen ${styles.desk}`} data-own-sound>
      <div className={styles.head}>
        <div>
          <h1 className="p-title">{tx('Jack’s desk', 'El escritorio de Jack')}</h1>
          <p className={`p-body-2 ${styles.hint}`}>{hint}</p>
        </div>
        <button type="button" className={styles.sound} onClick={toggleSound} aria-pressed={sound} aria-label={tx('Sounds', 'Sonidos')}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4.5 9.5h3l4.5-4v13l-4.5-4h-3z" />
            {sound ? (
              <>
                <path className={styles.wave1} d="M15.5 9.2a4 4 0 0 1 0 5.6" />
                <path className={styles.wave2} d="M18.2 6.8a7.5 7.5 0 0 1 0 10.4" />
              </>
            ) : (
              <path d="m16 9.5 5 5m0-5-5 5" />
            )}
          </svg>
        </button>
      </div>

      <BrainCard
        connected={connected}
        href={BRAIN.href}
        stageRef={tracks.brain}
        showStill={!(mode === '3d' && drawn)}
        start={sweep === 'never'}
        firing={firing}
        fading={!!leaving && leaving !== 'brain'}
        handlers={{ onPointerDown: (e) => onDown('brain')(e), onPointerMove: (e) => onMove('brain')(e), onPointerUp: (e) => onUp('brain')(e), onClick: (e) => onClick('brain')(e) }}
      />

      <h2 className={styles.section}>{tx('Jack’s tools', 'Las herramientas de Jack')}</h2>
      <ul className={styles.grid} aria-label={tx('Jack’s tools', 'Las herramientas de Jack')} data-leaving={leaving ? '' : undefined}>
        {TOOLS.map((t, i) => {
          const n = badges[t.id] ?? 0;
          const start = false;
          const isFlipped = flipped === t.id;
          const style = { '--i': i, '--a': t.tint[0], '--b': t.tint[1] } as CSSProperties;
          return (
            <li key={t.id} className={styles.cell} style={style} data-leaving={leaving === t.id ? '' : undefined}>
              <Link
                href={t.href}
                className={styles.tile}
                aria-label={label(t.id, tx(t.label, t.labelEs))}
                data-flipped={isFlipped ? '' : undefined}
                data-hot={n > 0 || start ? '' : undefined}
                data-start={start ? '' : undefined}
                onPointerDown={onDown(t.id)}
                onPointerMove={onMove(t.id)}
                onPointerUp={onUp(t.id)}
                onPointerCancel={onUp(t.id)}
                onPointerLeave={onUp(t.id)}
                onClick={onClick(t.id)}
                onContextMenu={(e) => e.preventDefault()}
                draggable={false}
              >
                <span className={styles.card}>
                  <span className={styles.front}>
                    <span className={styles.stage} ref={tracks[t.id]} />
                    <Image
                      src={`/portal/models/stills/${t.id}.png`}
                      alt=""
                      width={480}
                      height={480}
                      className={`${styles.still} ${mode === '3d' && drawn ? styles.stillGone : ''}`}
                      loading={i < 3 ? 'eager' : undefined}
                      draggable={false}
                    />
                    <span className={styles.name}>{tx(t.name, t.nameEs)}</span>
                    <span className={styles.sheen} />
                    <span className={styles.glint} />
                    {n > 0 && <span className={styles.badge}>{n > 9 ? '9+' : n}</span>}
                  </span>
                  <span className={styles.back}>
                    <span className={styles.big}>{backs[t.id].big}</span>
                    <span className={styles.line}>{backs[t.id].line}</span>
                    <span className={styles.go}>
                      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h13m-5-5 5 5-5 5" /></svg>
                    </span>
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>

      <FreeTools />

      {mode === '3d' && <GridCanvas tracks={tracks} handleRef={handle} onReady={onReady} />}
    </main>
  );
}

const FREE_TOOLS = [
  { href: '/portal/desk/replies', name: 'Reply helper', nameEs: 'Ayuda para responder', line: 'Not sure what to say? Get a message ready to send.', lineEs: '¿No sabes qué decir? Ten un mensaje listo para enviar.', paths: ['M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-7l-4.5 3.5V16H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z', 'M8.5 9.5h7M8.5 12.5h4'] },
  { href: '/portal/desk/quote', name: 'Quote maker', nameEs: 'Hacer cotizaciones', line: 'A clean quote with your name on it, ready to send.', lineEs: 'Una cotización limpia con tu nombre, lista para enviar.', paths: ['M7 3h7l4 4v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z', 'M14 3v4h4', 'M9 12h6M9 16h4'] },
  { href: '/portal/desk/review-card', name: 'Review card', nameEs: 'Tarjeta de reseñas', line: 'A QR code and link that take people to your reviews.', lineEs: 'Un código QR y un enlace que llevan a la gente a tus reseñas.', paths: ['M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z', 'M14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2'] },
  { href: '/portal/desk/idea', name: 'Idea starter', nameEs: 'Arranca tu idea', line: 'Just an idea? What to charge and your first 10 customers.', lineEs: '¿Solo una idea? Cuánto cobrar y tus primeros 10 clientes.', paths: ['M9 18h6M10 21h4', 'M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z'] },
];

/** Puts the finger highlight under the touch and returns the offset from the tile's center (-1..1). */
function moveSheen(el: HTMLElement, e: PointerEvent) {
  const r = el.getBoundingClientRect();
  const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
  const y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
  el.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
  el.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
  return { nx: x * 2 - 1, ny: y * 2 - 1 };
}
