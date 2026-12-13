'use client';

// A day with Jack at the owner's own business, played once it scrolls into view.
// It never plays a generic day: until their name, business and a few answers are saved, it asks for them.
import { useEffect, useRef, useState } from 'react';
import { useLang } from '@/lib/portal/lang';
import { usePortal } from '@/lib/portal/store';
import { isSoloKind, kindName, kindOf, type Kind } from '@/lib/portal/kinds';
import type { PortalUser, ReachChannel, SaleShape } from '@/lib/portal/types';
import { bareOne, dayBeats, type DayAnswers } from './jackDayScript';
import s from './JackDay.module.css';

const STEP_MS = 1500;
const HOLD_MS = 4200;

const CHANNELS: [ReachChannel, string, string][] = [
  ['text', 'Text', 'Mensajes'],
  ['dms', 'DMs', 'DMs'],
  ['calls', 'Calls', 'Llamadas'],
  ['walkins', 'Walk-ins', 'En persona'],
];

const SHAPES: [SaleShape, string, string][] = [
  ['job', 'Book a job', 'Agendar un trabajo'],
  ['order', 'Take an order', 'Tomar un pedido'],
  ['item', 'Sell an item', 'Vender algo'],
  ['appointment', 'Book an appointment', 'Dar una cita'],
];

function guessShape(kind: Kind): SaleShape {
  if (kind.visit === 'order') return 'order';
  if (kind.visit === 'job' || kind.visit === 'project') return 'job';
  return 'appointment';
}

function savedAnswers(user: PortalUser | null): DayAnswers | null {
  const name = user?.firstName.trim();
  const business = user?.business.trim();
  const sells = user?.sells?.trim();
  const one = user?.oneCalled?.trim();
  if (!name || !business || !sells || !one || !user?.reachedBy || !user.shape) return null;
  return { name, business, sells, one, channel: user.reachedBy, shape: user.shape };
}

export function JackDay() {
  const { state } = usePortal();
  const [editing, setEditing] = useState(false);
  const answers = savedAnswers(state.user);

  if (!answers || editing) return <DayQuestions onDone={() => setEditing(false)} />;
  return <DayPlayer key={JSON.stringify(answers)} answers={answers} onChange={() => setEditing(true)} />;
}

function DayQuestions({ onDone }: { onDone: () => void }) {
  const { tx } = useLang();
  const { state, update } = usePortal();
  const user = state.user;
  const kind = kindOf(user);
  const ownKind = Boolean(user?.kinds?.length || user?.kind) && !isSoloKind(kind);
  const [draft, setDraft] = useState({
    name: user?.firstName ?? '',
    business: user?.business ?? '',
    sells: user?.sells ?? (ownKind ? kindName(kind) : ''),
    one: user?.oneCalled ?? '',
    channel: user?.reachedBy,
    shape: user?.shape ?? guessShape(kind),
  });
  const set = (patch: Partial<typeof draft>) => setDraft((d) => ({ ...d, ...patch }));
  const filled = Boolean(draft.name.trim() && draft.business.trim() && draft.sells.trim() && bareOne(draft.one) && draft.channel);

  const play = (e: React.FormEvent) => {
    e.preventDefault();
    if (!filled) return;
    update((st) => ({
      ...st,
      user: {
        email: '',
        ...st.user,
        firstName: draft.name.trim(),
        business: draft.business.trim(),
        sells: draft.sells.trim(),
        oneCalled: bareOne(draft.one),
        reachedBy: draft.channel,
        shape: draft.shape,
      },
    }));
    onDone();
  };

  return (
    <form className={s.day} onSubmit={play} aria-label={tx('A day with Jack', 'Un día con Jack')}>
      <p className={s.head}><span className={s.dot} />{tx('A day with Jack', 'Un día con Jack')}</p>
      <p className={s.intro}>{tx('See a day with Jack at your business. A few quick answers and it plays.', 'Mira un día con Jack en tu negocio. Unas respuestas rápidas y empieza.')}</p>
      <div className={s.pair}>
        <label className={s.field}>
          <span className={s.label}>{tx('Your first name', 'Tu nombre')}</span>
          <input className={s.input} value={draft.name} onChange={(e) => set({ name: e.target.value })} autoComplete="given-name" placeholder="Carlos" />
        </label>
        <label className={s.field}>
          <span className={s.label}>{tx('Business name', 'Nombre del negocio')}</span>
          <input className={s.input} value={draft.business} onChange={(e) => set({ business: e.target.value })} autoComplete="organization" placeholder="ABC Cleaning" />
        </label>
      </div>
      <label className={s.field}>
        <span className={s.label}>{tx('What do you sell or do?', '¿Qué vendes o haces?')}</span>
        <input className={s.input} value={draft.sells} onChange={(e) => set({ sells: e.target.value })} placeholder={tx('Sneakers, cakes, house cleaning', 'Tenis, pasteles, limpieza de casas')} />
      </label>
      <label className={s.field}>
        <span className={s.label}>{tx('What do you call one?', '¿Cómo le llamas a uno?')}</span>
        <input className={s.input} value={draft.one} onChange={(e) => set({ one: e.target.value })} placeholder={tx('a pair, a plate, a job', 'un par, un plato, un trabajo')} />
      </label>
      <fieldset className={s.field}>
        <legend className={s.label}>{tx('How do customers usually reach you?', '¿Cómo te contactan tus clientes?')}</legend>
        <div className={s.chips}>
          {CHANNELS.map(([id, en, es]) => (
            <button key={id} type="button" className={s.chip} aria-pressed={draft.channel === id} onClick={() => set({ channel: id })}>
              {tx(en, es)}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className={s.field}>
        <legend className={s.label}>{tx('A sale usually means you…', 'Una venta normalmente es…')}</legend>
        <div className={s.chips}>
          {SHAPES.map(([id, en, es]) => (
            <button key={id} type="button" className={s.chip} aria-pressed={draft.shape === id} onClick={() => set({ shape: id })}>
              {tx(en, es)}
            </button>
          ))}
        </div>
      </fieldset>
      <button type="submit" className={s.play} disabled={!filled}>{tx('Play my day', 'Ver mi día')}</button>
    </form>
  );
}

function DayPlayer({ answers, onChange }: { answers: DayAnswers; onChange: () => void }) {
  const { tx, lang } = useLang();
  const beats = dayBeats(answers, lang);

  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(0);
  const [inView, setInView] = useState(false);
  // Only ever renders in the browser: the tools provider shows a blank frame on the server.
  const [still] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (still) return;
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, [still]);

  useEffect(() => {
    if (!inView) return;
    const done = shown >= beats.length;
    const t = setTimeout(() => setShown(done ? 0 : shown + 1), done ? HOLD_MS : shown === 0 ? 400 : STEP_MS);
    return () => clearTimeout(t);
  }, [inView, shown, beats.length]);

  return (
    <div ref={ref} className={s.day} aria-label={tx('A day with Jack', 'Un día con Jack')}>
      <div className={s.top}>
        <p className={s.head}><span className={s.dot} />{tx(`Jack · today at ${answers.business}`, `Jack · hoy en ${answers.business}`)}</p>
        <button type="button" className={s.change} onClick={onChange}>{tx('Change', 'Cambiar')}</button>
      </div>
      <ol className={s.list}>
        {beats.map((beat, i) => (
          <li key={i} className={s.beat} data-who={beat.who} data-on={still || i < shown ? '' : undefined}>
            <span className={s.time}>{beat.tag ? `${beat.time} · ${beat.tag}` : beat.time}</span>
            <span className={s.text}>
              {beat.text}
              {beat.sign && <span className={s.sign}>{beat.sign}</span>}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
