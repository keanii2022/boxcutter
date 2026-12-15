'use client';

// A real owner's inbox sweep: Jack reads Gmail headers on the server, the owner swipes, and only the
// people they keep are saved. Skipped people and the rest of the results never leave this screen.
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/portal/Icon';
import { haptic } from '@/components/portal/ui';
import { SWEEP_DAYS, keepPeople, notYetKept, toCustomer, type SweepPerson, type SweepResult } from '@/lib/jackWork/sweep';
import { runGmailSweep } from '@/lib/portal/jackWork';
import { both, useLang } from '@/lib/portal/lang';
import { nowIso, usePortal } from '@/lib/portal/store';
import type { IconName } from '@/lib/portal/types';
import { Deck } from './Deck';
import { useReducedMotion } from './motion';
import s from './sweep.module.css';

type Beat = 'start' | 'reading' | 'cards' | 'summary' | 'problem';
const BEAT_DOT: Record<Beat, number> = { start: 0, reading: 1, problem: 1, cards: 2, summary: 2 };
const LEAVE_MS = 200;

export function RealSweep() {
  const { state, update, logActivity, logHistory } = usePortal();
  const { tx } = useLang();
  const reduced = useReducedMotion();
  const [beat, setBeat] = useState<Beat>('start');
  const [leaving, setLeaving] = useState(false);
  const [problem, setProblem] = useState<Extract<SweepResult, { ok: false }>['reason']>('error');
  const [read, setRead] = useState(0);
  const [dealt, setDealt] = useState<SweepPerson[]>([]);
  const [decided, setDecided] = useState<Record<string, boolean>>({});
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const go = useCallback((next: Beat) => {
    setLeaving(true);
    timers.current.push(setTimeout(() => { setBeat(next); setLeaving(false); window.scrollTo(0, 0); }, LEAVE_MS));
  }, []);

  // Keeps are saved as they're swiped, so closing mid-deck loses nothing the owner already kept.
  const saved = useRef(new Set<string>());
  const decide = (id: string, keep: boolean) => {
    setDecided((d) => ({ ...d, [id]: keep }));
    const person = dealt.find((p) => p.id === id);
    if (!keep || !person) return;
    if (!state.desk.customers.some((c) => c.email?.toLowerCase() === person.email)) saved.current.add(id);
    update((st) => ({ ...st, desk: { ...st.desk, customers: keepPeople(st.desk.customers, [person]) } }));
  };
  const keepRest = () => dealt.filter((p) => !(p.id in decided)).forEach((p) => decide(p.id, true));
  // Undoing a keep takes back a person this sweep added; someone already on the desk stays, with Gmail on their card.
  const undo = (id: string) => {
    setDecided((d) => { const next = { ...d }; delete next[id]; return next; });
    if (!saved.current.delete(id)) return;
    update((st) => ({ ...st, desk: { ...st.desk, customers: st.desk.customers.filter((c) => c.id !== id) } }));
  };

  const start = async () => {
    haptic();
    go('reading');
    const result = await runGmailSweep();
    if (!result.ok) {
      setProblem(result.reason);
      go('problem');
      return;
    }
    setRead(result.read);
    setDealt(notYetKept(state.desk.customers, result.people));
    setDecided({});
    saved.current.clear();
    go('cards');
  };

  const kept = dealt.filter((p) => decided[p.id] === true);
  const left = dealt.filter((p) => !(p.id in decided));

  const finish = useCallback(() => {
    const count = (kind: SweepPerson['kind']) => kept.filter((p) => p.kind === kind).length;
    update((st) => ({
      ...st,
      desk: { ...st.desk, sweep: { ...st.desk.sweep, status: 'done', sources: ['gmail'], ranAt: nowIso(), found: { clients: kept.length, regulars: count('regular'), quotes: count('quote'), unpaid: 0, reviews: 0 } } },
    }));
    logActivity('found', both(
      `Read ${SWEEP_DAYS} days of Gmail (read-only): kept ${kept.length} of ${dealt.length} people.`,
      `Leí ${SWEEP_DAYS} días de Gmail (solo lectura): guardaste ${kept.length} de ${dealt.length} personas.`,
    ));
    logHistory('you', both('Let Jack read Gmail (read-only)', 'Dejaste que Jack leyera Gmail (solo lectura)'));
    haptic(24);
    go('summary');
  }, [kept, dealt.length, update, logActivity, logHistory, go]);

  const deckDone = beat === 'cards' && !leaving && left.length === 0;
  useEffect(() => {
    if (!deckDone) return;
    const t = setTimeout(finish, dealt.length ? 260 : 900);
    return () => clearTimeout(t);
  }, [deckDone, finish, dealt.length]);

  return (
    <main className={s.flow} data-beat={beat}>
      <div className={s.top}>
        <Link href="/portal/desk" className={s.close} aria-label={tx('Close the sweep', 'Cerrar el repaso')} onClick={() => haptic()}>
          <Icon name="x" size={20} />
        </Link>
        <ol className={s.dots} aria-label={tx(`Step ${BEAT_DOT[beat] + 1} of 3`, `Paso ${BEAT_DOT[beat] + 1} de 3`)}>
          {[0, 1, 2].map((i) => <li key={i} data-on={i <= BEAT_DOT[beat]} />)}
        </ol>
        <span className={s.topSpacer} />
      </div>

      <div className={s.beat} data-leaving={leaving} key={beat}>
        {beat === 'start' && (
          <>
            <header className={s.head}>
              <h1 className="p-title">{tx('Let me read your Gmail', 'Déjame leer tu Gmail')}</h1>
              <p className={s.sub}>{tx(
                `I’ll look at who you emailed with in the last ${SWEEP_DAYS} days: names, dates and subject lines. I don’t open your messages, send anything or change your inbox.`,
                `Voy a ver con quién te escribiste en los últimos ${SWEEP_DAYS} días: nombres, fechas y asuntos. No abro tus mensajes, no envío nada y no cambio tu bandeja.`,
              )}</p>
              <p className={s.sub}>{tx('Then you pick who I keep. Anyone you skip, I forget.', 'Luego eliges a quién guardo. A quien saltes, lo olvido.')}</p>
            </header>
            <div className="p-step-footer">
              <button type="button" className="p-btn p-btn--primary p-btn--block" onClick={start}>{tx('Start', 'Empezar')}</button>
            </div>
          </>
        )}

        {beat === 'reading' && (
          <div className={s.rangeReadout} role="status">
            <span className={s.rangeBig}>{SWEEP_DAYS}</span>
            <span className={s.rangeSince}>{tx('days of Gmail. Reading now, usually under a minute…', 'días de Gmail. Leyendo, suele tardar menos de un minuto…')}</span>
          </div>
        )}

        {beat === 'problem' && <Problem reason={problem} onRetry={start} />}

        {beat === 'cards' && (
          <>
            <header className={s.head}>
              <h1 className="p-title">{tx('Who should I keep?', '¿A quién me quedo?')}</h1>
              <p className={s.sub}>{tx('Swipe right to keep, left to skip. I only work with the people you keep.', 'Desliza a la derecha para guardar, a la izquierda para saltar. Solo trabajo con los que guardes.')}</p>
            </header>
            {left.length > 0 && (
              <Deck
                people={left.map(toCustomer)}
                sources={['gmail']}
                total={dealt.length}
                reduced={reduced}
                onDecide={decide}
                onUndo={undo}
                onKeepRest={keepRest}
              />
            )}
          </>
        )}

        {beat === 'summary' && <Summary kept={kept} dealt={dealt.length} read={read} />}
      </div>
    </main>
  );
}

function Problem({ reason, onRetry }: { reason: Extract<SweepResult, { ok: false }>['reason']; onRetry: () => void }) {
  const { tx } = useLang();
  const reconnect = reason === 'expired' || reason === 'not-connected';
  return (
    <>
      <header className={s.head}>
        <h1 className="p-title">{reconnect ? tx('Gmail needs a reconnect', 'Gmail necesita reconectarse') : tx('I couldn’t read Gmail just now', 'No pude leer Gmail ahora')}</h1>
        <p className={s.sub}>{reconnect
          ? tx('Your Gmail sign-in ran out. Connect it again and I’ll start from here. Nothing was kept.', 'Tu sesión de Gmail venció. Conéctala otra vez y empiezo desde aquí. No guardé nada.')
          : tx('Nothing was kept and nothing changed. Try again in a bit.', 'No guardé nada y no cambió nada. Inténtalo en un rato.')}</p>
      </header>
      <div className="p-step-footer">
        {reconnect
          ? <Link href="/portal/connect" className="p-btn p-btn--primary p-btn--block" onClick={() => haptic()}>{tx('Reconnect Gmail', 'Reconectar Gmail')}</Link>
          : <button type="button" className="p-btn p-btn--primary p-btn--block" onClick={onRetry}>{tx('Try again', 'Intentar otra vez')}</button>}
      </div>
    </>
  );
}

function Summary({ kept, dealt, read }: { kept: SweepPerson[]; dealt: number; read: number }) {
  const { tx } = useLang();
  const count = (kind: SweepPerson['kind']) => kept.filter((p) => p.kind === kind).length;
  const rows: { icon: IconName; n: number; word: string }[] = [
    { icon: 'receipt', n: count('quote'), word: count('quote') === 1 ? tx('open quote', 'cotización abierta') : tx('open quotes', 'cotizaciones abiertas') },
    { icon: 'repeat', n: count('regular'), word: count('regular') === 1 ? tx('regular', 'cliente fijo') : tx('regulars', 'clientes fijos') },
    { icon: 'users', n: count('customer'), word: count('customer') === 1 ? tx('past customer', 'cliente anterior') : tx('past customers', 'clientes anteriores') },
  ];
  return (
    <div className={s.summary}>
      <span className={s.summaryBadge}><Icon name="check" size={28} stroke={2.4} /></span>
      <header className={s.head}>
        <h1 className="p-title">{tx('All sorted', 'Todo en orden')}</h1>
        <p className={s.sub}>{tx(
          `I read ${read} emails from the last ${SWEEP_DAYS} days. Nothing was sent and nothing in Gmail changed.`,
          `Leí ${read} correos de los últimos ${SWEEP_DAYS} días. No envié nada y no cambié nada en Gmail.`,
        )}</p>
      </header>

      <div className={s.resultCard}>
        <div className={s.resultHero}>
          <span className={s.resultBig}>{kept.length}</span>
          <span className={s.resultBigLabel}>{kept.length === 1 ? tx('person I know now', 'persona que ya conozco') : tx('people I know now', 'personas que ya conozco')}</span>
        </div>
        <ul className={s.resultRows}>
          {rows.map((r, i) => (
            <li key={r.icon} className={s.resultRow} style={{ animationDelay: `${180 + i * 90}ms` }}>
              <span className={s.resultIcon}><Icon name={r.icon} size={18} /></span>
              <span className={s.resultMain}>
                <span className={s.resultLine}><strong>{r.n}</strong> {r.word}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className={s.resultFoot}>
          {dealt
            ? tx(`You kept ${kept.length} of the ${dealt} people I showed you.`, `Guardaste ${kept.length} de las ${dealt} personas que te mostré.`)
            : tx('No one new in your mail since last time.', 'Nadie nuevo en tu correo desde la última vez.')}
        </p>
      </div>

      <div className="p-step-footer">
        <Link href="/portal/desk" className="p-btn p-btn--primary p-btn--block" onClick={() => haptic()}>{tx('Go to your desk', 'Ir a tu escritorio')}</Link>
      </div>
    </div>
  );
}
