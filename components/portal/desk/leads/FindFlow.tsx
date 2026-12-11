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
import s from './leads.module.css';

type Kind = LeadKind | 'any';
type Phase = 'ask' | 'scan' | 'done';

type KindChoice = { id: Kind; label: string; line: string; words: string };

const SURPRISE = { id: 'any', label: 'Surprise me', line: 'Whoever fits best' } as const;

const KINDS: Record<Trade, KindChoice[]> = {
  groomer: [
    { id: 'referrers', label: 'Walkers and daycares', line: 'They see dogs every day', words: 'dog walkers and daycares' },
    { id: 'local', label: 'Vets, shops, cafes', line: 'Places owners already trust', words: 'vets and pet spots' },
    { id: 'buildings', label: 'Apartment buildings', line: 'Lots of dogs, one call', words: 'pet-friendly buildings' },
    { ...SURPRISE, words: 'places that send dogs your way' },
  ],
  cleaner: [
    { id: 'referrers', label: 'Realtors and property managers', line: 'Every move needs a clean', words: 'realtors and property managers' },
    { id: 'local', label: 'Offices and shops', line: 'Small spaces, weekly work', words: 'offices and shops' },
    { id: 'buildings', label: 'Apartment buildings', line: 'Move-outs every month', words: 'apartment buildings' },
    { ...SURPRISE, words: 'places that need a good clean' },
  ],
  landscaper: [
    { id: 'referrers', label: 'Realtors and stagers', line: 'Curb appeal sells houses', words: 'realtors and home stagers' },
    { id: 'local', label: 'Shops and restaurants', line: 'Storefronts with planters', words: 'shops and restaurants' },
    { id: 'buildings', label: 'HOAs and apartments', line: 'Shared lawns, one contract', words: 'HOAs and apartment buildings' },
    { ...SURPRISE, words: 'places that need yard work' },
  ],
  handyman: [
    { id: 'referrers', label: 'Realtors and property managers', line: 'Fix lists before every sale', words: 'realtors and property managers' },
    { id: 'local', label: 'Shops and cafes', line: 'Small repairs, steady work', words: 'shops and cafes' },
    { id: 'buildings', label: 'Apartment buildings', line: 'Repairs between tenants', words: 'apartment buildings' },
    { ...SURPRISE, words: 'places with a fix-it list' },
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
  const cap = capInfo(state);
  const kinds = KINDS[tradeOf(state.user)];
  const [kind, setKind] = useState<Kind>();
  const kindWords = kinds.find((k) => k.id === (kind ?? 'any'))?.words;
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
      if (pool.length) logActivity('found', `Found ${pool.length} new ${pool.length === 1 ? 'lead' : 'leads'} for you: ${kindWords} within ${radius} ${radius === 1 ? 'mile' : 'miles'}.`);
    }, 1700 + Math.max(pool.length - 1, 0) * 1000 + 500));
  };

  const scanLines = [`Looking at ${kindWords} within ${radius} ${radius === 1 ? 'mile' : 'miles'}`, 'Skipping anyone who already books with you', 'Writing a call script for each one'];
  const dealtLeads = dealt.map((id) => state.desk.leads.find((l) => l.id === id)).filter((l): l is Lead => !!l);

  if (cap.left === 0 && phase === 'ask') {
    return (
      <div className={s.find}>
        <div className={s.empty}>
          <span className={s.emptyMark}><Icon name="check" size={26} /></span>
          <p className={s.emptyTitle}>That&rsquo;s all {cap.week} for this week</p>
          <p>Fresh ones start again Monday morning.</p>
        </div>
        {cap.plan === 'jack' && <p className={s.softLine}>Jacques finds more: 75 a week.</p>}
        <Button variant="secondary" block onClick={onDone}>Back to the list</Button>
      </div>
    );
  }

  return (
    <div className={s.find}>
      {phase === 'ask' && (kind || radius) && (
        <div className={s.answered}>
          {kind && <span className={s.answeredChip}><Icon name="check" size={14} />{kinds.find((k) => k.id === kind)?.label}</span>}
          {radius && <span className={s.answeredChip}><Icon name="check" size={14} />{radius === 12 ? 'Whole city' : `${radius} mi`}</span>}
        </div>
      )}

      {phase === 'ask' && !kind && (
        <section className={s.question}>
          <h2 className={s.questionTitle}>Who should I look for?</h2>
          <div className={s.answers}>
            {kinds.map((k, i) => (
              <button key={k.id} type="button" className={s.answer} style={{ '--i': i } as CSSProperties} onClick={() => { haptic(10); setKind(k.id); }}>
                {k.label}
                <small>{k.line}</small>
              </button>
            ))}
          </div>
        </section>
      )}

      {phase === 'ask' && kind && !radius && (
        <section className={s.question}>
          <h2 className={s.questionTitle}>How far will you drive?</h2>
          <div className={s.answers}>
            {radii.map((r, i) => (
              <button key={r} type="button" className={s.answer} style={{ '--i': i } as CSSProperties} onClick={() => { haptic(10); setRadius(r); }}>
                {r === 12 ? 'Whole city' : `${r} ${r === 1 ? 'mile' : 'miles'}`}
              </button>
            ))}
          </div>
          <JacquesHint id="radius">Jacques adds the whole city, not just 5 miles.</JacquesHint>
        </section>
      )}

      {phase === 'ask' && kind && radius && (
        <section className={s.question}>
          <h2 className={s.questionTitle}>How many today?</h2>
          <div className={s.answers}>
            {counts.map((n, i) => (
              <button key={n} type="button" className={s.answer} style={{ '--i': i } as CSSProperties} onClick={() => start(n)}>{n} leads</button>
            ))}
            <button type="button" className={s.answer} style={{ '--i': counts.length } as CSSProperties} onClick={() => start(cap.left)}>
              As many as I can
              <small>{cap.left} leads left this week</small>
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
            <div className={s.scan} aria-label="Jack is looking">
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
              ? `${dealtLeads.length} new on your call list.`
              : `Nobody new within ${radius} ${radius === 1 ? 'mile' : 'miles'} for that. Try a wider circle?`}
          </p>
          {dealtLeads.length
            ? <Button block onClick={onDone}>Back to today&rsquo;s list</Button>
            : <Button variant="secondary" block onClick={() => { setRadius(undefined); setPhase('ask'); }}>Pick another distance</Button>}
        </>
      )}
      <div ref={followRef} className={s.follow} aria-hidden="true" />
    </div>
  );
}
