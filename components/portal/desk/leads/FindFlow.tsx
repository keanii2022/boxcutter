'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Icon } from '@/components/portal/Icon';
import { Button, haptic } from '@/components/portal/ui';
import { usePortal } from '@/lib/portal/store';
import type { LeadKind } from '@/lib/portal/desk/leads';
import { tradeOf } from '@/lib/portal/trades';
import type { Lead, Trade } from '@/lib/portal/types';
import { capInfo, findPool, useLeadActions } from './leadLogic';
import { JacquesHint, LeadCard } from './LeadBits';
import { both, useLang } from '@/lib/portal/lang';
import s from './leads.module.css';

type Kind = LeadKind | 'any';
type Phase = 'ask' | 'scan' | 'done';

/** Each wording as [English, Spanish]. */
type Pair = readonly [string, string];
type KindChoice = { id: Kind; label: Pair; line: Pair; words: Pair };

const SURPRISE = { id: 'any', label: ['Surprise me', 'Sorpréndeme'], line: ['Whoever fits best', 'Quien encaje mejor'] } as const;

const KINDS: Record<Trade, KindChoice[]> = {
  groomer: [
    { id: 'referrers', label: ['Walkers and daycares', 'Paseadores y guarderías'], line: ['They see dogs every day', 'Ven perros todos los días'], words: ['dog walkers and daycares', 'paseadores y guarderías caninas'] },
    { id: 'local', label: ['Vets, shops, cafes', 'Veterinarios, tiendas, cafés'], line: ['Places owners already trust', 'Lugares en los que los dueños ya confían'], words: ['vets and pet spots', 'veterinarios y tiendas de mascotas'] },
    { id: 'buildings', label: ['Apartment buildings', 'Edificios de departamentos'], line: ['Lots of dogs, one call', 'Muchos perros, una llamada'], words: ['pet-friendly buildings', 'edificios pet friendly'] },
    { ...SURPRISE, words: ['places that send dogs your way', 'lugares que te pueden mandar perros'] },
  ],
  cleaner: [
    { id: 'referrers', label: ['Realtors and property managers', 'Agentes y administradores'], line: ['Every move needs a clean', 'Cada mudanza necesita limpieza'], words: ['realtors and property managers', 'agentes inmobiliarios y administradores'] },
    { id: 'local', label: ['Offices and shops', 'Oficinas y tiendas'], line: ['Small spaces, weekly work', 'Espacios chicos, trabajo semanal'], words: ['offices and shops', 'oficinas y tiendas'] },
    { id: 'buildings', label: ['Apartment buildings', 'Edificios de departamentos'], line: ['Move-outs every month', 'Mudanzas cada mes'], words: ['apartment buildings', 'edificios de departamentos'] },
    { ...SURPRISE, words: ['places that need a good clean', 'lugares que necesitan una buena limpieza'] },
  ],
  landscaper: [
    { id: 'referrers', label: ['Realtors and stagers', 'Agentes y decoradores'], line: ['Curb appeal sells houses', 'Una buena fachada vende casas'], words: ['realtors and home stagers', 'agentes inmobiliarios y decoradores'] },
    { id: 'local', label: ['Shops and restaurants', 'Tiendas y restaurantes'], line: ['Storefronts with planters', 'Locales con jardineras'], words: ['shops and restaurants', 'tiendas y restaurantes'] },
    { id: 'buildings', label: ['HOAs and apartments', 'HOAs y departamentos'], line: ['Shared lawns, one contract', 'Jardines compartidos, un contrato'], words: ['HOAs and apartment buildings', 'HOAs y edificios de departamentos'] },
    { ...SURPRISE, words: ['places that need yard work', 'lugares que necesitan jardinería'] },
  ],
  handyman: [
    { id: 'referrers', label: ['Realtors and property managers', 'Agentes y administradores'], line: ['Fix lists before every sale', 'Arreglos antes de cada venta'], words: ['realtors and property managers', 'agentes inmobiliarios y administradores'] },
    { id: 'local', label: ['Shops and cafes', 'Tiendas y cafés'], line: ['Small repairs, steady work', 'Arreglos chicos, trabajo constante'], words: ['shops and cafes', 'tiendas y cafés'] },
    { id: 'buildings', label: ['Apartment buildings', 'Edificios de departamentos'], line: ['Repairs between tenants', 'Arreglos entre inquilinos'], words: ['apartment buildings', 'edificios de departamentos'] },
    { ...SURPRISE, words: ['places with a fix-it list', 'lugares con cosas por arreglar'] },
  ],
};

/** "Find me customers": three quick taps, then leads deal in one by one like Jack is finding them live. */
export function FindFlow({ onDone, onOpen, onCall, onEmail }: {
  onDone: () => void;
  onOpen: (lead: Lead) => void;
  onCall: (lead: Lead) => void;
  onEmail: (lead: Lead) => void;
}) {
  const { state } = usePortal();
  const { release, logActivity } = useLeadActions();
  const { tx } = useLang();
  const cap = capInfo(state);
  const kinds = KINDS[tradeOf(state.user)];
  const [kind, setKind] = useState<Kind>();
  const kindWords = kinds.find((k) => k.id === (kind ?? 'any'))?.words ?? ['', ''];
  const [radius, setRadius] = useState<number>();
  const [phase, setPhase] = useState<Phase>('ask');
  const [dealt, setDealt] = useState<string[]>([]);
  const [scanStep, setScanStep] = useState(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const followRef = useRef<HTMLDivElement>(null);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // Keep the newest card and the shimmer in view as they deal in.
  useEffect(() => {
    if (dealt.length || phase === 'done') followRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }, [dealt.length, phase]);

  const radii = cap.plan === 'jacques' ? [1, 3, 5, 12] : [1, 3, 5];
  const counts = [3, 5].filter((n) => n < cap.left);

  const start = (count: number) => {
    haptic(12);
    setPhase('scan');
    const pool = findPool(state, kind ?? 'any', radius ?? 5, count);

    [1, 2].forEach((step) => timers.current.push(setTimeout(() => setScanStep(step), step * 850)));
    pool.forEach((lead, i) => {
      timers.current.push(setTimeout(() => {
        release(lead);
        setDealt((ids) => [...ids, lead.id]);
        haptic(6);
      }, 1700 + i * 1000));
    });
    timers.current.push(setTimeout(() => {
      setPhase('done');
      if (pool.length) {
        const n = pool.length;
        const mi = radius === 1 ? 'mile' : 'miles';
        logActivity('found', both(
          `Found ${n} new ${n === 1 ? 'lead' : 'leads'} for you: ${kindWords[0]} within ${radius} ${mi}.`,
          `Te encontré ${n} ${n === 1 ? 'cliente nuevo' : 'clientes nuevos'}: ${kindWords[1]} a menos de ${radius} ${radius === 1 ? 'milla' : 'millas'}.`,
        ));
      }
    }, 1700 + Math.max(pool.length - 1, 0) * 1000 + 500));
  };

  const scanLines = [
    tx(`Looking at ${kindWords[0]} within ${radius} ${radius === 1 ? 'mile' : 'miles'}`, `Buscando ${kindWords[1]} a menos de ${radius} ${radius === 1 ? 'milla' : 'millas'}`),
    tx('Skipping anyone who already books with you', 'Saltando a quien ya reserva contigo'),
    tx('Writing a call script for each one', 'Escribiendo un guion de llamada para cada uno'),
  ];
  const dealtLeads = dealt.map((id) => state.desk.leads.find((l) => l.id === id)).filter((l): l is Lead => !!l);

  if (cap.left === 0 && phase === 'ask') {
    return (
      <div className={s.find}>
        <div className={s.empty}>
          <span className={s.emptyMark}><Icon name="check" size={26} /></span>
          <p className={s.emptyTitle}>{tx(`That’s all ${cap.week} for this week`, `Esos son los ${cap.week} de esta semana`)}</p>
          <p>{tx('Fresh ones start again Monday morning.', 'Los nuevos empiezan otra vez el lunes en la mañana.')}</p>
        </div>
        {cap.plan === 'jack' && <p className={s.softLine}>{tx('Jacques finds more: 75 a week.', 'Jacques encuentra más: 75 por semana.')}</p>}
        <Button variant="secondary" block onClick={onDone}>{tx('Back to the list', 'Volver a la lista')}</Button>
      </div>
    );
  }

  return (
    <div className={s.find}>
      {phase === 'ask' && (kind || radius) && (
        <div className={s.answered}>
          {kind && <span className={s.answeredChip}><Icon name="check" size={14} />{tx(...(kinds.find((k) => k.id === kind)?.label ?? ['', '']))}</span>}
          {radius && <span className={s.answeredChip}><Icon name="check" size={14} />{radius === 12 ? tx('Whole city', 'Toda la ciudad') : `${radius} mi`}</span>}
        </div>
      )}

      {phase === 'ask' && !kind && (
        <section className={s.question}>
          <h2 className={s.questionTitle}>{tx('Who should I look for?', '¿A quién busco?')}</h2>
          <div className={s.answers}>
            {kinds.map((k, i) => (
              <button key={k.id} type="button" className={s.answer} style={{ '--i': i } as CSSProperties} onClick={() => { haptic(10); setKind(k.id); }}>
                {tx(...k.label)}
                <small>{tx(...k.line)}</small>
              </button>
            ))}
          </div>
        </section>
      )}

      {phase === 'ask' && kind && !radius && (
        <section className={s.question}>
          <h2 className={s.questionTitle}>{tx('How far will you drive?', '¿Hasta dónde manejas?')}</h2>
          <div className={s.answers}>
            {radii.map((r, i) => (
              <button key={r} type="button" className={s.answer} style={{ '--i': i } as CSSProperties} onClick={() => { haptic(10); setRadius(r); }}>
                {r === 12 ? tx('Whole city', 'Toda la ciudad') : tx(`${r} ${r === 1 ? 'mile' : 'miles'}`, `${r} ${r === 1 ? 'milla' : 'millas'}`)}
              </button>
            ))}
          </div>
          <JacquesHint id="radius">{tx('Jacques adds the whole city, not just 5 miles.', 'Jacques busca en toda la ciudad, no solo a 5 millas.')}</JacquesHint>
        </section>
      )}

      {phase === 'ask' && kind && radius && (
        <section className={s.question}>
          <h2 className={s.questionTitle}>{tx('How many today?', '¿Cuántos hoy?')}</h2>
          <div className={s.answers}>
            {counts.map((n, i) => (
              <button key={n} type="button" className={s.answer} style={{ '--i': i } as CSSProperties} onClick={() => start(n)}>{tx(`${n} leads`, `${n} clientes`)}</button>
            ))}
            <button type="button" className={s.answer} style={{ '--i': counts.length } as CSSProperties} onClick={() => start(cap.left)}>
              {tx('As many as I can', 'Todos los que pueda')}
              <small>{cap.left === 1 ? tx('1 lead left this week', 'Queda 1 esta semana') : tx(`${cap.left} leads left this week`, `Quedan ${cap.left} esta semana`)}</small>
            </button>
          </div>
        </section>
      )}

      {phase !== 'ask' && (
        <div className={s.stack} aria-live="polite">
          {dealtLeads.map((lead) => (
            <LeadCard key={lead.id} lead={lead} dealt onOpen={() => onOpen(lead)} onCall={() => onCall(lead)} onEmail={() => onEmail(lead)} />
          ))}
          {phase === 'scan' && (
            <div className={s.scan} aria-label={tx('Jack is looking', 'Jack está buscando')}>
              <span className={s.scanText}><span className={s.scanDot} />{scanLines[Math.min(scanStep, 2)]}&hellip;</span>
              <span className={s.bar} />
              <span className={s.bar} />
              <span className={s.bar} />
            </div>
          )}
        </div>
      )}

      {phase === 'done' && (
        <>
          <p className={s.foundLine}>
            <Icon name="check" size={20} stroke={2.2} />
            {dealtLeads.length
              ? tx(`${dealtLeads.length} new on your call list.`, dealtLeads.length === 1 ? '1 nuevo en tu lista de llamadas.' : `${dealtLeads.length} nuevos en tu lista de llamadas.`)
              : tx(
                `Nobody new within ${radius} ${radius === 1 ? 'mile' : 'miles'} for that. Try a wider circle?`,
                `Nadie nuevo a menos de ${radius} ${radius === 1 ? 'milla' : 'millas'}. ¿Probamos más lejos?`,
              )}
          </p>
          {dealtLeads.length
            ? <Button block onClick={onDone}>{tx('Back to today’s list', 'Volver a la lista de hoy')}</Button>
            : <Button variant="secondary" block onClick={() => { setRadius(undefined); setPhase('ask'); }}>{tx('Pick another distance', 'Elegir otra distancia')}</Button>}
        </>
      )}
      <div ref={followRef} className={s.follow} aria-hidden="true" />
    </div>
  );
}
