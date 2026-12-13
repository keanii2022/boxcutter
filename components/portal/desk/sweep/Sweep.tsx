'use client';

// The inbox sweep: Jack's first job, done in front of the owner so they can watch him do it.
// Four beats on one full-screen flow: pick apps, pick how far back, watch him sort, keep or skip who he found.
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Icon } from '@/components/portal/Icon';
import { haptic, useToast } from '@/components/portal/ui';
import { accountInfo } from '@/lib/portal/catalog';
import { SWEEP_SOURCES, poolFor, rangeLabel, sweepFinds, sweepPool } from '@/lib/portal/desk/sweep';
import { both, useLang } from '@/lib/portal/lang';
import { tradeOf } from '@/lib/portal/trades';
import { nowIso, usePortal } from '@/lib/portal/store';
import type { AccountId, Customer, PortalState, Sweep as SweepState, SweepRange } from '@/lib/portal/types';
import { Pick } from './Pick';
import { Range } from './Range';
import { Sorting } from './Sorting';
import { Deck } from './Deck';
import { Summary } from './Summary';
import { rhythms } from '../regulars/regularsLogic';
import { buildScript, slotOf } from './script';
import type { SweepClock } from './SweepCanvas';
import { appNames } from './words';
import s from './sweep.module.css';

const SweepCanvas = dynamic(() => import('./SweepCanvas'), { ssr: false });

type Beat = 'pick' | 'range' | 'sort' | 'cards' | 'summary';
const BEAT_DOT: Record<Beat, number> = { pick: 0, range: 1, sort: 2, cards: 3, summary: 3 };
const LEAVE_MS = 200;
const ZOOM_MS = 1150;

const motionQuery = () => window.matchMedia('(prefers-reduced-motion: reduce)');
const subscribeMotion = (cb: () => void) => { const q = motionQuery(); q.addEventListener('change', cb); return () => q.removeEventListener('change', cb); };
const useReducedMotion = () => useSyncExternalStore(subscribeMotion, () => motionQuery().matches, () => false);

const withSweep = (st: PortalState, sweep: Partial<SweepState>): PortalState => ({ ...st, desk: { ...st.desk, sweep: { ...st.desk.sweep, ...sweep } } });

export function Sweep() {
  const { state, update, logActivity, logHistory } = usePortal();
  const toast = useToast();
  const reduced = useReducedMotion();
  const { tx } = useLang();
  const sweep = state.desk.sweep;

  // A sweep left "running" (a reload mid-sort) never finished, so it counts as not run.
  const [prior] = useState<SweepState>(() => (sweep.status === 'running' ? { ...sweep, status: sweep.ranAt ? 'done' : 'never' } : sweep));
  useEffect(() => {
    if (sweep.status === 'running') update((st) => withSweep(st, prior));
    // Leaving mid-sort puts things back the way they were; leaving on the cards keeps them for next time.
    return () => update((st) => (st.desk.sweep.status === 'running' ? withSweep(st, prior) : st));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const again = prior.status === 'done';
  const [beat, setBeat] = useState<Beat>(sweep.status === 'review' ? 'cards' : 'pick');
  const [leaving, setLeaving] = useState(false);
  const [sources, setSources] = useState<AccountId[]>(again || sweep.status === 'review' ? sweep.sources : SWEEP_SOURCES.filter((id) => state.connections.some((c) => c.account === id && c.status === 'connected')));
  const [range, setRange] = useState<SweepRange>(sweep.range);
  const [scene, setScene] = useState<'off' | 'sort' | 'zoom'>('off');
  const [runId, setRunId] = useState(0);
  const clock = useRef<SweepClock>({ t: 0, paused: false });
  const slotRefs = useRef<(HTMLElement | null)[]>([]);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const reviewing = sweep.status === 'review' && (beat === 'cards' || beat === 'summary');
  const found = useMemo(() => (reviewing ? sweep.found : sweepFinds(sources, range)), [reviewing, sweep.found, sources, range]);
  const script = useMemo(() => buildScript(sources, range, found), [sources, range, found]);

  // Who's on the cards: the first sweep shows everyone it found, a re-run only who's new or was skipped before.
  const [deckIds, setDeckIds] = useState<string[] | null>(null);
  if (beat === 'cards' && !deckIds && sweep.status === 'review') {
    const poolIds = new Set(sweepPool().map((p) => p.id));
    const fromPool = state.desk.customers.filter((c) => poolIds.has(c.id));
    setDeckIds((sweep.ranAt ? fromPool.filter((c) => c.kept === null) : fromPool).map((c) => c.id));
  }
  const deckPeople = state.desk.customers.filter((c) => deckIds?.includes(c.id) && c.kept === null);
  const keptCount = state.desk.customers.filter((c) => deckIds?.includes(c.id) && c.kept === true).length;

  const go = useCallback((next: Beat) => {
    setLeaving(true);
    timers.current.push(setTimeout(() => { setBeat(next); setLeaving(false); window.scrollTo(0, 0); }, LEAVE_MS));
  }, []);

  // Preload the 3D bits while the owner is still choosing, so the sort starts the moment they tap.
  useEffect(() => {
    if (beat === 'pick' && !reduced) import('./SweepCanvas').then((m) => m.preloadSweepModels());
  }, [beat, reduced]);

  const isConnected = (id: AccountId) => state.connections.some((c) => c.account === id && c.status === 'connected');
  const connect = (id: AccountId) => {
    update((st) => ({
      ...st,
      connections: [...st.connections.filter((c) => c.account !== id), { account: id, status: 'connected', scopes: ['read'], at: nowIso() }],
    }));
    logHistory('you', both(`Connected ${accountInfo(id).label} (read-only)`, `Conectaste ${accountInfo(id).label} (solo lectura)`));
  };

  const start = () => {
    clock.current = { t: 0, paused: false };
    setRunId((n) => n + 1);
    update((st) => withSweep(st, { status: 'running', sources, range }));
    if (!reduced) setScene('sort');
    go('sort');
  };

  const stop = () => {
    clock.current.paused = true;
    update((st) => withSweep(st, prior));
    setScene('off');
    go('pick');
    toast(tx('Stopped. I didn’t keep anything.', 'Paré. No guardé nada.'));
  };

  const sortDone = () => {
    update((st) => {
      const byId = new Map(st.desk.customers.map((c) => [c.id, c]));
      // Only people who show up in the apps he was allowed to read.
      for (const p of poolFor(tradeOf(st.user)).filter((x) => x.sources.some((id) => sources.includes(id)))) {
        const had = byId.get(p.id);
        byId.set(p.id, had?.kept === true ? { ...had, ...p, kept: true } : { ...p, kept: null });
      }
      const next = withSweep(st, { status: 'review', sources, range, found });
      return { ...next, desk: { ...next.desk, customers: [...byId.values()] } };
    });
    setDeckIds(null);
    if (scene === 'sort') {
      // Let the camera's push-in read for a beat before the cards deal over it.
      setScene('zoom');
      timers.current.push(setTimeout(() => setScene('off'), ZOOM_MS));
      timers.current.push(setTimeout(() => go('cards'), 380));
    } else go('cards');
  };

  const finish = useCallback(() => {
    const final = onDesk(state, found);
    update((st) => withSweep(st, { status: 'done', sources, range, found: onDesk(st, found), ranAt: nowIso() }));
    const [en, es] = [appNames(sources, 'and'), appNames(sources, 'y')];
    logActivity('found', both(
      `Read ${en} (read-only): ${final.clients} clients, ${final.regulars} regulars, ${final.unpaid} who owe you.`,
      `Leí ${es} (solo lectura): ${final.clients} ${final.clients === 1 ? 'cliente' : 'clientes'}, ${final.regulars} ${final.regulars === 1 ? 'cliente fijo' : 'clientes fijos'}, ${final.unpaid} ${final.unpaid === 1 ? 'te debe' : 'te deben'}.`,
    ));
    logHistory('you', both(`Let Jack read ${en} (read-only)`, `Dejaste que Jack leyera ${es} (solo lectura)`));
    haptic(24);
    go('summary');
  }, [update, logActivity, logHistory, sources, range, found, go, state]);

  const setKept = (ids: string[], kept: Customer['kept']) =>
    update((st) => ({ ...st, desk: { ...st.desk, customers: st.desk.customers.map((c) => (ids.includes(c.id) ? { ...c, kept } : c)) } }));

  // The last card gone means the deck is done.
  const empty = beat === 'cards' && !leaving && deckIds !== null && deckPeople.length === 0 && sweep.status === 'review';
  useEffect(() => {
    if (!empty) return;
    const t = setTimeout(finish, deckIds?.length ? 260 : 900);
    return () => clearTimeout(t);
  }, [empty, finish, deckIds]);

  // Edge pills: one per stream slot, showing the app(s) that fly in from there.
  const slots = useMemo(() => {
    const out: AccountId[][] = [];
    [...new Set(script.items.map((it) => it.source))].forEach((id, i) => {
      const { side, row } = slotOf(i);
      (out[row * 2 + (side === 1 ? 1 : 0)] ??= []).push(id);
    });
    return out;
  }, [script]);

  const readLine = range === 'all'
    ? tx(`everything in ${appNames(sources)}`, `todo lo de ${appNames(sources)}`)
    : tx(`${rangeLabel(range)} of ${appNames(sources)}`, `${rangeLabel(range)} de ${appNames(sources)}`);

  return (
    <main className={s.flow} data-beat={beat}>
      <div className={s.top}>
        <Link href="/portal/desk" className={s.close} aria-label={tx('Close the sweep', 'Cerrar el repaso')} onClick={() => haptic()}>
          <Icon name="x" size={20} />
        </Link>
        <ol className={s.dots} aria-label={tx(`Step ${BEAT_DOT[beat] + 1} of 4`, `Paso ${BEAT_DOT[beat] + 1} de 4`)}>
          {[0, 1, 2, 3].map((i) => <li key={i} data-on={i <= BEAT_DOT[beat]} />)}
        </ol>
        <span className={s.topSpacer} />
      </div>

      {scene !== 'off' && (
        <div className={s.stage} data-phase={scene} aria-hidden="true">
          <SweepCanvas key={runId} script={script} clock={clock} phase={scene === 'zoom' ? 'zoom' : 'sort'} slotRefs={slotRefs} />
          {slots.map((ids, slot) => ids && (
            <span key={slot} ref={(el) => { slotRefs.current[slot] = el; }} className={s.pill} data-side={slot % 2 ? 'right' : 'left'}>
              {ids.map((id) => <Icon key={id} name={accountInfo(id).icon} size={15} />)}
            </span>
          ))}
        </div>
      )}

      <div className={s.beat} data-leaving={leaving} key={beat}>
        {beat === 'pick' && (
          <Pick picked={sources} setPicked={setSources} isConnected={isConnected} connect={connect} again={again} onNext={() => go('range')} />
        )}
        {beat === 'range' && <Range sources={sources} range={range} setRange={setRange} onBack={() => go('pick')} onStart={start} />}
        {beat === 'sort' && (
          <Sorting key={runId} script={script} found={found} clock={clock} reduced={reduced} onFinish={sortDone} onStop={stop} />
        )}
        {beat === 'cards' && (
          <>
            <header className={s.head}>
              <h1 className="p-title">{tx('Who should I keep?', '¿A quién me quedo?')}</h1>
              <p className={s.sub}>{tx('Swipe right to keep, left to skip. I only work with the people you keep.', 'Desliza a la derecha para guardar, a la izquierda para saltar. Solo trabajo con los que guardes.')}</p>
            </header>
            {deckPeople.length > 0 && (
              <Deck
                people={deckPeople}
                sources={sources}
                total={deckIds?.length ?? deckPeople.length}
                reduced={reduced}
                onDecide={(id, keep) => setKept([id], keep)}
                onUndo={(id) => setKept([id], null)}
                onKeepRest={() => setKept(deckPeople.map((p) => p.id), true)}
              />
            )}
          </>
        )}
        {beat === 'summary' && (
          <Summary found={onDesk(state, found)} kept={keptCount} dealt={deckIds?.length ?? 0} sourcesLine={readLine} reduced={reduced} />
        )}
      </div>
    </main>
  );
}

/** The summary's numbers, counted from the desk itself, so each row matches what its tool shows once the owner opens it. */
function onDesk(st: PortalState, found: SweepState['found']): SweepState['found'] {
  const r = rhythms(st);
  return {
    ...found,
    regulars: r.due.length + r.soon.length + r.quiet.length,
    quotes: st.desk.quotes.filter((q) => q.stage === 'sent' || q.stage === 'opened').length,
    unpaid: st.desk.quotes.filter((q) => q.stage === 'invoiced').length,
    reviews: st.desk.reviews.length,
  };
}
