'use client';

// Idea starter: free for anyone, built for people who signed up with just an idea.
// An overview of three parts (what to charge, first 10 customers, launch checklist), one question per screen inside each.
// Everything saves to state.freeTools.idea as they go; the math and copy live in lib/portal/tools/idea.ts.
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/portal/Icon';
import { Button, Chip, haptic, useToast } from '@/components/portal/ui';
import { IDEA_KIND, kindOf, type Kind } from '@/lib/portal/kinds';
import { usePortal } from '@/lib/portal/store';
import {
  askMessage, checksFor, cleanWhat, countLimits, countPeople, CUSHIONS, forPerson, formatHours, guessWhat, hasPriceLine,
  hoursInMinutes, MAX_PRICE, MIN_HOURS, money, PARSE_PROBLEM, perUnit, plural, priceFor, priceSentence, priceTooBig, readNumber,
  readPlan, SLOT_GROUPS, STATUSES, unitOf, unitsForGoal, unitWord, withoutPriceLine, withPriceLine,
  type AskStatus, type CheckId, type IdeaPlan, type PriceResult, type Unit,
} from '@/lib/portal/tools/idea';

import type { IconName } from '@/lib/portal/types';
import s from './IdeaStarter.module.css';
import { useDeskHref } from '@/components/portal/desk/DeskBase';

const STEPS = ['overview', 'what', 'hours', 'costs', 'batchCost', 'perBatch', 'minutes', 'pay', 'price', 'people', 'ask', 'checklist'] as const;
type Step = (typeof STEPS)[number];

const isStep = (v: string | null): v is Step => STEPS.includes(v as Step);

function backOf(step: Exclude<Step, 'overview'>, product: boolean): { to: Step; label: string } {
  switch (step) {
    case 'costs': return { to: 'hours', label: 'Hours' };
    case 'perBatch': return { to: 'batchCost', label: 'Batch cost' };
    case 'minutes': return { to: 'perBatch', label: 'Batch size' };
    case 'pay': return product ? { to: 'minutes', label: 'Minutes' } : { to: 'costs', label: 'Costs' };
    case 'ask': return { to: 'people', label: 'First 10' };
    default: return { to: 'overview', label: 'Idea starter' };
  }
}

const stepUrl = (step: Step) => (step === 'overview' ? window.location.pathname : `?step=${step}`);

const isExternal = (href: string) => href.startsWith('http');

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function IdeaStarter() {
  const deskHref = useDeskHref();
  const { state, update } = usePortal();
  const toast = useToast();

  // On the sample desk the free tool still speaks as them, not as the made-up owner.
  const me = state.planRequest?.user ?? state.user;
  const kind = kindOf(me);
  const plan = readPlan(state.freeTools?.idea);
  const guess = kind === IDEA_KIND ? '' : guessWhat(kind.label);
  const what = plan.what ?? guess;
  const unit = unitOf(plan, kind);
  const word = unitWord(unit, kind);
  const product = unit === 'item';
  const price = priceFor(plan, kind);
  const tooBig = priceTooBig(plan, kind);
  const costs = readNumber(product ? plan.batchCost : plan.costs);
  const hasCosts = costs.ok && costs.value > 0;
  const checks = checksFor(kind, what);
  const owner = me?.firstName ?? '';
  const suggested = askMessage({ what, owner, price: plan.sharePrice ? price?.price : undefined, unit: word });
  const shared = plan.message ?? suggested;
  const firstPriceStep: Step = product ? 'batchCost' : 'hours';

  // A skipped idea is saved as '', so only a plan that never answered opens on the question.
  const [step, setStep] = useState<Step>(() => (plan.what === undefined && !guess ? 'what' : 'overview'));
  // Steps this visit came through, so the on-screen back can pop history instead of stacking a new entry.
  const trail = useRef<Step[]>([]);

  // The step lives in the URL so the phone's back gesture steps back inside the tool and a reload keeps your place.
  useEffect(() => {
    const sync = () => {
      const wanted = new URLSearchParams(window.location.search).get('step');
      if (isStep(wanted)) setStep(wanted);
      else if (trail.current.length > 0) setStep('overview');
      trail.current.pop();
      window.scrollTo({ top: 0 });
    };
    if (isStep(new URLSearchParams(window.location.search).get('step'))) sync();
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  const go = (next: Step) => {
    haptic();
    trail.current.push(step);
    setStep(next);
    window.history.pushState(null, '', stepUrl(next));
    window.scrollTo({ top: 0 });
  };

  // Up to a parent step the way the phone would: pop our own entry when it's the one we came from.
  const goUp = (to: Step) => {
    haptic();
    if (trail.current.at(-1) === to) {
      window.history.back();
      return;
    }
    setStep(to);
    window.history.replaceState(null, '', stepUrl(to));
    window.scrollTo({ top: 0 });
  };

  const save = (change: (p: IdeaPlan) => IdeaPlan) =>
    update((st) => ({ ...st, freeTools: { ...st.freeTools, idea: change(readPlan(st.freeTools?.idea)) } }));

  const picker = <UnitPicker kind={kind} unit={unit} onUnit={(u) => save((p) => ({ ...p, unit: u }))} />;

  const setPerson = (i: number, change: (p: IdeaPlan['people'][number]) => IdeaPlan['people'][number]) =>
    save((p) => ({ ...p, people: p.people.map((x, j) => (j === i ? change(x) : x)) }));

  const startOver = () => {
    const before = state.freeTools?.idea;
    update((st) => ({ ...st, freeTools: { ...st.freeTools, idea: undefined } }));
    if (!guess) go('what');
    toast('Started over', {
      label: 'Undo',
      run: () => {
        update((st) => ({ ...st, freeTools: { ...st.freeTools, idea: before } }));
        setStep('overview');
        window.history.replaceState(null, '', stepUrl('overview'));
      },
    });
  };

  return (
    <main className={`p-screen ${s.screen}`}>
      {step === 'overview' ? (
        <Link href={deskHref()} className="p-back" onClick={() => haptic()}>
          <Icon name="arrowLeft" size={18} />Desk
        </Link>
      ) : (
        <button type="button" className="p-back" onClick={() => goUp(backOf(step, product).to)}>
          <Icon name="arrowLeft" size={18} />{backOf(step, product).label}
        </button>
      )}

      {step === 'overview' && (
        <Overview
          plan={plan}
          what={what}
          priceLine={price ? `${money(price.price)} ${perUnit(word)}` : null}
          checks={checks.map((c) => c.id)}
          product={product}
          firstName={owner}
          go={(next) => go(next === 'price' && !price ? firstPriceStep : next)}
          onStartOver={startOver}
        />
      )}

      {step === 'what' && (
        <WhatStep
          initial={what}
          onSave={(next) => { save((p) => ({ ...p, what: cleanWhat(next) })); goUp('overview'); }}
          onSkip={() => { save((p) => ({ ...p, what: p.what ?? '' })); goUp('overview'); }}
        />
      )}

      {step === 'hours' && (
        <NumberStep
          title={`How long does one ${unit === 'hour' ? 'job' : word} take?`}
          body="Your best guess, start to finish. You can change it any time."
          label="Hours"
          value={plan.hours}
          suffix="hours"
          chips={['1', '2', '3', '4']}
          chipLabel={(c) => `${c} hr${c === '1' ? '' : 's'}`}
          check={(v) => (v < MIN_HOURS ? `At least ${MIN_HOURS} hours (15 minutes).` : '')}
          helper={(v) => (v >= MIN_HOURS ? hoursInMinutes(v) : '')}
          onChange={(v) => save((p) => ({ ...p, hours: v }))}
          onNext={() => go('costs')}
        />
      )}

      {step === 'costs' && (
        <NumberStep
          title={`What does each ${unit === 'hour' ? 'job' : word} cost you?`}
          body="Supplies, gas, parking, anything you pay for to do it. Leave it blank if nothing."
          label="Costs"
          value={plan.costs}
          prefix="$"
          optional
          onChange={(v) => save((p) => ({ ...p, costs: v }))}
          onNext={() => go('pay')}
        />
      )}

      {step === 'batchCost' && (
        <NumberStep
          title="What does one batch cost to make?"
          body="Ingredients, materials and packaging for one batch. Leave it blank if nothing."
          label="Cost per batch"
          value={plan.batchCost}
          prefix="$"
          optional
          onChange={(v) => save((p) => ({ ...p, batchCost: v }))}
          onNext={() => go('perBatch')}
        />
      )}

      {step === 'perBatch' && (
        <NumberStep
          title="How many does one batch make?"
          body="Count the ones you can sell."
          label="Items per batch"
          value={plan.perBatch}
          suffix="items"
          chips={['6', '12', '24']}
          check={(v) => (v < 1 ? 'At least 1.' : '')}
          onChange={(v) => save((p) => ({ ...p, perBatch: v }))}
          onNext={() => go('minutes')}
        />
      )}

      {step === 'minutes' && (
        <NumberStep
          title="How many minutes of your time per item?"
          body="Hands-on time for one, packing included. A batch of 12 that takes an hour is 5 minutes each."
          label="Minutes per item"
          value={plan.itemMinutes}
          suffix="min"
          optional
          onChange={(v) => save((p) => ({ ...p, itemMinutes: v }))}
          onNext={() => go('pay')}
        />
      )}

      {step === 'pay' && (
        <NumberStep
          title="What do you want to earn an hour?"
          body="What an hour of your time is worth to you. Your number, not a market rate."
          label="Your pay per hour"
          value={plan.pay}
          prefix="$"
          suffix="/ hour"
          nextLabel="See my price"
          check={(v) => (tooBig
            ? `That works out to over ${money(MAX_PRICE)} ${perUnit(word)}. Check your numbers.`
            : v === 0 && !hasCosts ? 'With no pay and no costs there’s nothing to charge. Add what an hour is worth to you.' : '')}
          onChange={(v) => save((p) => ({ ...p, pay: v }))}
          onNext={() => go('price')}
        />
      )}

      {step === 'price' && (
        price ? (
          <PriceStep
            picker={picker}
            price={price}
            cushion={plan.cushion}
            word={word}
            goal={plan.goal}
            onCushion={(c) => save((p) => ({ ...p, cushion: c }))}
            onCount={(n) => save((p) => ({ ...p, jobsPerWeek: n }))}
            onGoal={(n) => save((p) => ({ ...p, goal: n }))}
            onEdit={() => go(firstPriceStep)}
            onDone={() => goUp('overview')}
          />
        ) : (
          <div className={s.empty}>
            <h1 className="p-title-m">{tooBig ? 'That price looks too big' : 'A few numbers first'}</h1>
            {picker}
            <p className="p-body-2">
              {tooBig
                ? `Your numbers work out to over ${money(MAX_PRICE)} ${perUnit(word)}. Check for an extra zero.`
                : product ? 'Four quick questions and you’ll have a price per item.' : 'Three quick questions and you’ll have a price.'}
            </p>
            <Button icon="arrowRight" onClick={() => go(firstPriceStep)}>{tooBig ? 'Check my numbers' : 'Start'}</Button>
          </div>
        )
      )}

      {step === 'people' && (
        <PeopleStep
          plan={plan}
          message={shared}
          onName={(i, name) => setPerson(i, (x) => ({ name, status: name.trim() ? x.status : 'not' }))}
          onStatus={(i, status) => setPerson(i, (x) => ({ ...x, status }))}
          onTexted={(i, name) => {
            setPerson(i, (x) => ({ ...x, status: 'asked' }));
            toast(`Marked ${name} as asked`, { label: 'Undo', run: () => setPerson(i, (x) => ({ ...x, status: 'not' })) });
          }}
          onAsk={() => go('ask')}
        />
      )}

      {step === 'ask' && (
        <AskStep
          what={what}
          text={shared}
          edited={plan.message !== undefined}
          price={price?.price}
          priceLine={price ? priceSentence(price.price, word) : ''}
          sharePrice={plan.sharePrice}
          onEdit={(text) => save((p) => ({ ...p, message: text === suggested ? undefined : text }))}
          onSharePrice={(on, text) => save((p) => ({ ...p, sharePrice: on, message: text }))}
          onReset={() => save((p) => ({ ...p, message: undefined }))}
          onCopied={(ok) => toast(ok ? 'Copied' : 'Couldn’t copy. Press and hold the message to copy it.')}
          onFixIdea={() => go('what')}
        />
      )}

      {step === 'checklist' && (
        <ChecklistStep
          checks={checks}
          done={plan.done}
          priceLine={price ? `${money(price.price)} ${perUnit(word)}` : null}
          onToggle={(id) => {
            const next = plan.done.includes(id) ? plan.done.filter((d) => d !== id) : [...plan.done, id];
            save((p) => ({ ...p, done: next }));
            const allDone = checks.every((c) => next.includes(c.id));
            if (allDone && !plan.done.includes(id)) toast('All done. You’re ready to open.');
          }}
          onPrice={() => go(price ? 'price' : firstPriceStep)}
        />
      )}
    </main>
  );
}

function Overview({ plan, what, priceLine, checks, product, firstName, go, onStartOver }: {
  plan: IdeaPlan; what: string; priceLine: string | null; checks: CheckId[]; product: boolean; firstName: string;
  go: (s: Step) => void; onStartOver: () => void;
}) {
  const people = countPeople(plan);
  const numbers = product ? [plan.batchCost, plan.perBatch, plan.itemMinutes, plan.pay] : [plan.hours, plan.costs, plan.pay];
  const filled = numbers.filter((v) => readNumber(v).ok).length;
  const done = plan.done.filter((id) => checks.includes(id)).length;
  const parts: { step: Step; icon: IconName; title: string; line: string; progress: number }[] = [
    {
      step: 'price', icon: 'dollar', title: 'What to charge',
      line: priceLine ?? 'Work it out from your own numbers',
      progress: priceLine ? 1 : filled / numbers.length,
    },
    {
      step: 'people', icon: 'users', title: 'First 10 customers',
      line: people.named === 0
        ? 'Ten people you could ask, and what to say'
        : `${people.named} named · ${people.asked} asked · ${people.yes} said yes`,
      progress: (people.named + people.asked + people.yes) / 30,
    },
    {
      step: 'checklist', icon: 'check', title: 'Launch checklist',
      line: done === 0 ? `${checks.length} small steps to open` : `${done} of ${checks.length} done`,
      progress: done / checks.length,
    },
  ];
  const started = priceLine !== null || people.named > 0 || plan.done.length > 0 || filled > 0;

  return (
    <>
      <header className="p-page-header">
        <span className="p-eyebrow">Idea starter · Free</span>
        <h1 className="p-title">{firstName ? `${firstName}, let’s get it going` : 'Let’s get it going'}</h1>
        <p className="p-body-2">Three parts, any order. It all saves as you go.</p>
        <button type="button" className={s.idea} onClick={() => go('what')}>
          {what ? <>I’m starting <strong>{what}</strong></> : <strong>Add your idea</strong>}
          <span aria-hidden="true">·</span> <span className={s.ideaChange}>{what ? 'change' : 'add'}</span>
        </button>
      </header>

      <div className={s.parts}>
        {parts.map((part, i) => (
          <button
            key={part.step}
            type="button"
            className={s.part}
            style={{ '--i': i } as React.CSSProperties}
            onClick={() => go(part.step)}
          >
            <span className={s.partIcon} data-done={part.progress >= 1 ? '' : undefined}>
              <Icon name={part.progress >= 1 ? 'check' : part.icon} size={22} />
            </span>
            <span className={s.partMain}>
              <span className={s.partTitle}><span className={s.partNum}>{i + 1}</span>{part.title}</span>
              <span className={s.partLine}>{part.line}</span>
              <span className={s.bar} aria-hidden="true"><span style={{ width: `${Math.round(Math.min(1, part.progress) * 100)}%` }} /></span>
            </span>
            <Icon name="chevronRight" size={18} />
          </button>
        ))}
      </div>

      <p className={s.jackLine}>Once you’re booked, Jack handles the texts so you can do the work.</p>

      {started && (
        <div className={s.outs}>
          <Button variant="ghost" small icon="undo" onClick={onStartOver}>Start over</Button>
        </div>
      )}

      <p className={s.footnote}>General info, not legal or tax advice.</p>
    </>
  );
}

function WhatStep({ initial, onSave, onSkip }: { initial: string; onSave: (what: string) => void; onSkip: () => void }) {
  const [value, setValue] = useState(initial);
  const ready = cleanWhat(value) !== '';
  return (
    <>
      <header className="p-page-header">
        <span className="p-eyebrow">Idea starter · Free</span>
        <h1 className="p-title">What’s the idea?</h1>
        <p className="p-body-2">Finish the sentence. A few words is plenty.</p>
      </header>
      <form className={s.fields} onSubmit={(e) => { e.preventDefault(); if (ready) onSave(value); }}>
        <label className={s.field}>
          <span className={s.fieldLabel}>I’m starting…</span>
          <input
            className="p-field"
            value={value}
            placeholder="a dog walking business"
            maxLength={80}
            autoComplete="off"
            autoFocus
            onChange={(e) => setValue(e.target.value)}
          />
        </label>
        <Button type="submit" block icon="check" disabled={!ready}>That’s it</Button>
      </form>
      <div className={s.outs}>
        <Button variant="ghost" small onClick={onSkip}>Skip for now</Button>
      </div>
    </>
  );
}

function NumberStep({
  title, body, label, value, prefix, suffix, chips, chipLabel, optional, check, helper, nextLabel = 'Next', onChange, onNext,
}: {
  title: string; body: string; label: string; value: string; prefix?: string; suffix?: string;
  chips?: string[]; chipLabel?: (c: string) => string; optional?: boolean; nextLabel?: string;
  /** A problem with an otherwise valid number, or ''. */
  check?: (v: number) => string;
  helper?: (v: number) => string;
  onChange: (v: string) => void; onNext: () => void;
}) {
  const parsed = readNumber(value);
  const problem = parsed.ok ? check?.(parsed.value) ?? '' : PARSE_PROBLEM[parsed.reason];
  const ready = parsed.ok ? !problem : optional && parsed.reason === 'empty';
  const help = parsed.ok && !problem ? helper?.(parsed.value) : '';
  return (
    <>
      <header className="p-page-header">
        <span className="p-eyebrow">What to charge</span>
        <h1 className="p-title-m">{title}</h1>
        <p className="p-body-2">{body}</p>
      </header>
      <form className={s.fields} onSubmit={(e) => { e.preventDefault(); if (ready) onNext(); }}>
        <label className={s.field}>
          <span className={s.fieldLabel}>{label}</span>
          <span className={s.number} data-prefix={prefix} data-suffix={suffix}>
            <input
              className="p-field"
              value={value}
              inputMode="decimal"
              maxLength={9}
              autoComplete="off"
              autoFocus
              aria-invalid={problem ? true : undefined}
              placeholder={optional ? '0' : undefined}
              onChange={(e) => onChange(e.target.value)}
            />
          </span>
          {problem && <span className={s.problem} role="alert">{problem}</span>}
          {help && <span className={s.helper}>{help}</span>}
          {chips && (
            <span className={s.chips}>
              {chips.map((c) => (
                <Chip key={c} picked={value === c} onClick={() => onChange(c)}>{chipLabel ? chipLabel(c) : c}</Chip>
              ))}
            </span>
          )}
        </label>
        <Button type="submit" block icon="arrowRight" disabled={!ready}>{nextLabel}</Button>
      </form>
    </>
  );
}

function Segmented<T extends string>({ label, options, value, onChange }: {
  label: string; options: { id: T; label: string }[]; value: T; onChange: (v: T) => void;
}) {
  return (
    <div className={s.segmented} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={o.id === value} onClick={() => { haptic(); onChange(o.id); }}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

function UnitPicker({ kind, unit, onUnit }: { kind: Kind; unit: Unit; onUnit: (u: Unit) => void }) {
  const options: Unit[] = kind.visit === 'job' ? ['job', 'hour', 'item'] : ['kind', 'job', 'hour', 'item'];
  return (
    <div className={s.units} role="group" aria-label="Price per">
      <span className={s.unitsLabel}>Price per</span>
      {options.map((u) => (
        <Chip key={u} picked={u === unit} onClick={() => onUnit(u)}>{unitWord(u, kind)}</Chip>
      ))}
    </div>
  );
}

const cents = (n: number) => Math.round(n * 100) / 100;

function PriceStep({ picker, price, cushion, word, goal, onCushion, onCount, onGoal, onEdit, onDone }: {
  picker: React.ReactNode; price: PriceResult; cushion: number; word: string; goal: number;
  onCushion: (c: number) => void; onCount: (n: number) => void; onGoal: (n: number) => void; onEdit: () => void; onDone: () => void;
}) {
  const { week, source } = price;
  const { max, step } = countLimits(price.unit);
  const payLine = source.kind === 'item'
    ? `${cents(price.workHours * 60)} min × ${money(price.pay)}/hr`
    : `${formatHours(price.workHours)} × ${money(price.pay)}`;
  const costLine = source.kind === 'item'
    ? ` · ${money(source.batchCost)} ÷ ${source.perBatch}`
    : source.kind === 'hour' ? ` · ${money(source.jobCosts)} over ${formatHours(source.jobHours)}` : '';
  const monthly = unitsForGoal(price, goal);
  return (
    <>
      <header className="p-page-header">
        <span className="p-eyebrow">What to charge</span>
        <h1 className="p-title-m">Here’s your price</h1>
      </header>

      {picker}

      <div className={s.card}>
        <span className={s.cardLabel}>Charge about</span>
        <span className={s.bigPrice}>{money(price.price)}<small> {perUnit(word)}</small></span>
        <dl className={s.math}>
          <div><dt>Your pay · {payLine}</dt><dd>{money(cents(price.time))}</dd></div>
          {cushion > 0 && <div><dt>+ Cushion · {Math.round(cushion * 100)}%</dt><dd>{money(cents(price.cushion))}</dd></div>}
          <div><dt>+ Costs{costLine}</dt><dd>{money(cents(price.costs))}</dd></div>
          {price.price !== cents(price.exact) && <div><dt>Adds up to</dt><dd>{money(cents(price.exact))}</dd></div>}
          <div className={s.mathRound}>
            <dt>{price.price !== cents(price.exact) ? 'Rounded up' : 'Your price'}</dt><dd>{money(price.price)}</dd>
          </div>
        </dl>
      </div>

      <section className="p-section">
        <div className="p-section-head"><h2 className="p-section-title">Cushion</h2></div>
        <Segmented
          label="Cushion"
          options={CUSHIONS.map((c) => ({ id: String(c), label: c === 0 ? 'None' : `${Math.round(c * 100)}%` }))}
          value={String(cushion)}
          onChange={(c) => onCushion(Number(c))}
        />
        <p className={`p-small ${s.hint}`}>Extra on top of your pay for slow weeks, taxes and no-shows, since not every hour gets paid.</p>
        <p className={`p-small ${s.hint}`}>
          If you work for yourself, you pay self-employment tax of 15.3% on most of your profit, on top of income tax.
          A cushion of 20–30% helps cover it.{' '}
          <a
            className={s.inlineLink}
            href="https://www.irs.gov/businesses/small-businesses-self-employed/self-employment-tax-social-security-and-medicare-taxes"
            target="_blank"
            rel="noopener noreferrer"
          >
            IRS: self-employment tax
          </a>
        </p>
      </section>

      <section className="p-section">
        <div className="p-section-head"><h2 className="p-section-title">A week at this price</h2></div>
        <div className={s.week}>
          <div className={s.stepper}>
            <button type="button" aria-label="Fewer" disabled={week.count <= 1} onClick={() => { haptic(); onCount(Math.max(1, week.count - step)); }}>−</button>
            <span><strong>{week.count}</strong> {plural(word, week.count)}</span>
            <button type="button" aria-label="More" disabled={week.count >= max} onClick={() => { haptic(); onCount(week.count + step); }}>+</button>
          </div>
          <dl className={s.math}>
            <div><dt>Coming in</dt><dd>{money(cents(week.income))}</dd></div>
            <div><dt>After costs, before taxes</dt><dd>{money(cents(week.afterCosts))}</dd></div>
            {price.unit !== 'hour' && <div><dt>Work</dt><dd>{formatHours(week.hours)}</dd></div>}
          </dl>
          {monthly !== null && <GoalLine goal={goal} count={monthly} word={word} onGoal={onGoal} />}
        </div>
      </section>

      {price.notes.length > 0 && (
        <ul className={s.notes}>
          {price.notes.map((n) => <li key={n}><Icon name="alert" size={15} />{n}</li>)}
        </ul>
      )}

      <p className={`p-small ${s.hint}`}>This comes from your numbers only. Before you settle, ask a couple of people what they’ve paid for something similar.</p>

      <div className={s.actions}>
        <Button block icon="check" onClick={onDone}>Looks good</Button>
        <Button block variant="secondary" icon="edit" onClick={onEdit}>Change my numbers</Button>
      </div>
    </>
  );
}

/** "To make $500 a month you'd need about N jobs a month." The goal is tap-to-change. */
function GoalLine({ goal, count, word, onGoal }: { goal: number; count: number; word: string; onGoal: (n: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const parsed = draft === null ? null : readNumber(draft);
  const valid = parsed?.ok && parsed.value >= 1;
  const commit = () => {
    if (parsed?.ok && parsed.value >= 1) onGoal(Math.round(parsed.value));
    setDraft(null);
  };
  return (
    <p className={s.goal}>
      To make{' '}
      {draft === null ? (
        <button type="button" className={s.goalAmount} aria-label={`Monthly goal ${money(goal)}. Tap to change.`} onClick={() => { haptic(); setDraft(String(goal)); }}>
          {money(goal)}
        </button>
      ) : (
        <span className={s.goalEdit}>
          $<input
            value={draft}
            inputMode="numeric"
            maxLength={7}
            autoFocus
            aria-label="Monthly goal in dollars"
            aria-invalid={valid ? undefined : true}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setDraft(null); }}
          />
        </span>
      )}{' '}
      a month you’d need about <strong>{count.toLocaleString('en-US')} {plural(word, count)}</strong> a month.
    </p>
  );
}

function PeopleStep({ plan, message, onName, onStatus, onTexted, onAsk }: {
  plan: IdeaPlan; message: string;
  onName: (i: number, name: string) => void; onStatus: (i: number, status: AskStatus) => void;
  onTexted: (i: number, name: string) => void; onAsk: () => void;
}) {
  const count = countPeople(plan);
  return (
    <>
      <header className="p-page-header">
        <span className="p-eyebrow">First 10 customers</span>
        <h1 className="p-title-m">Who could be your first 10?</h1>
        <p className="p-body-2">First names are enough. Here’s who to think of.</p>
        <span className={s.tally}>{count.named} of 10 named · {count.yes} said yes</span>
      </header>

      {SLOT_GROUPS.map((group, g) => (
        <section key={group.title} className="p-section">
          <div className="p-section-head"><h2 className="p-section-title">{group.title}</h2></div>
          <div className={s.slots}>
            {group.prompts.map((prompt, k) => {
              const i = g * 2 + k;
              const person = plan.people[i];
              const name = person.name.trim();
              const sms = `sms:?&body=${encodeURIComponent(forPerson(message, name))}`;
              return (
                <div key={i} className={s.slot}>
                  <div className={s.slotTop}>
                    <input
                      className={`p-field ${s.slotName}`}
                      value={person.name}
                      placeholder={prompt}
                      aria-label={`Person ${i + 1}: ${prompt}`}
                      maxLength={40}
                      autoCapitalize="words"
                      autoComplete="off"
                      onChange={(e) => onName(i, e.target.value)}
                    />
                    {name && (
                      <a
                        className={s.slotText}
                        href={sms}
                        aria-label={`Text ${name}`}
                        onClick={() => { haptic(); if (person.status === 'not') onTexted(i, name); }}
                      >
                        <Icon name="message" size={19} />
                      </a>
                    )}
                  </div>
                  {name && (
                    <div className={s.statuses} role="radiogroup" aria-label={`How it went with ${name}`}>
                      {STATUSES.map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          role="radio"
                          aria-checked={person.status === st.id}
                          data-status={st.id}
                          onClick={() => { haptic(); onStatus(i, st.id); }}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}

      <div className={s.endAction}>
        <Button block icon="message" onClick={onAsk}>What to say</Button>
      </div>
    </>
  );
}

function AskStep({ what, text, edited, price, priceLine, sharePrice, onEdit, onSharePrice, onReset, onCopied, onFixIdea }: {
  what: string; text: string; edited: boolean; price?: number; priceLine: string; sharePrice: boolean;
  onEdit: (text: string) => void; onSharePrice: (on: boolean, text: string | undefined) => void; onReset: () => void;
  onCopied: (ok: boolean) => void; onFixIdea: () => void;
}) {
  const sms = `sms:?&body=${encodeURIComponent(text)}`;
  // Once edited, the chip follows what the message actually says and edits the price line in place.
  const included = edited ? hasPriceLine(text) : sharePrice;
  const stale = edited && included && !text.includes(priceLine);
  const togglePrice = () => {
    if (!edited) onSharePrice(!sharePrice, undefined);
    else if (stale) onSharePrice(true, withPriceLine(text, priceLine));
    else onSharePrice(!included, included ? withoutPriceLine(text) : withPriceLine(text, priceLine));
  };

  return (
    <>
      <header className="p-page-header">
        <span className="p-eyebrow">First 10 customers</span>
        <h1 className="p-title-m">Here’s your message</h1>
        <p className="p-body-2">Edit it once here. Each Text button on your list adds that person’s name.</p>
      </header>

      {!what && (
        <button type="button" className={s.idea} onClick={onFixIdea}>
          <strong>Add your idea</strong> <span aria-hidden="true">·</span> <span className={s.ideaChange}>so the message says what it is</span>
        </button>
      )}

      {price !== undefined && price > 0 && (
        <div className={s.chips}>
          <Chip picked={included && !stale} onClick={togglePrice}>
            {stale ? 'Update my price' : included ? 'Price included' : 'Include my price'} · {money(price)}
          </Chip>
        </div>
      )}

      <div className={s.card}>
        <textarea
          className={s.message}
          value={text}
          onChange={(e) => onEdit(e.target.value)}
          aria-label="Your message. Tap to edit."
          rows={Math.max(4, text.split('\n').length + Math.ceil(text.length / 34))}
          spellCheck
        />
        <span className={s.editHint}>
          <Icon name="edit" size={13} />{edited ? 'Edited and saved' : 'Tap the message to edit it'}
          {edited && <button type="button" className={s.reset} onClick={() => { haptic(); onReset(); }}>Reset to suggested</button>}
        </span>
      </div>

      <div className={s.actions}>
        <Button block icon="copy" onClick={async () => onCopied(await copyText(text))}>Copy</Button>
        <a className="p-btn p-btn--secondary" href={sms} onClick={() => haptic()}><Icon name="message" size={19} />Text it</a>
      </div>
    </>
  );
}

function ChecklistStep({ checks, done, priceLine, onToggle, onPrice }: {
  checks: ReturnType<typeof checksFor>; done: CheckId[]; priceLine: string | null; onToggle: (id: CheckId) => void; onPrice: () => void;
}) {
  const deskHref = useDeskHref();
  const doneCount = checks.filter((c) => done.includes(c.id)).length;
  return (
    <>
      <header className="p-page-header">
        <span className="p-eyebrow">Launch checklist</span>
        <h1 className="p-title-m">Ready to open?</h1>
        <p className="p-body-2">Small steps. Tick them off as you go.</p>
        <span className={s.tally}>{doneCount} of {checks.length} done</span>
      </header>
      <ul className={s.checks}>
        {checks.map((c) => {
          const on = done.includes(c.id);
          return (
            <li key={c.id} className={s.check} data-done={on ? '' : undefined}>
              <button type="button" role="checkbox" aria-checked={on} className={s.checkHit} onClick={() => { haptic(); onToggle(c.id); }}>
                <span className={s.box}>{on && <Icon name="check" size={16} />}</span>
                <span className={s.checkMain}>
                  <span className={s.checkTitle}>{c.title}</span>
                  <span className={s.checkLine}>
                    {c.id === 'prices' && priceLine ? `Yours so far: ${priceLine}. ` : ''}{c.line}
                  </span>
                </span>
              </button>
              {c.links && (
                <span className={s.checkLinks}>
                  {c.links.map((l) => {
                    if (!('href' in l)) return <button key={l.label} type="button" className={s.link} onClick={onPrice}>{l.label}</button>;
                    return isExternal(l.href) ? (
                      <a key={l.label} href={l.href} className={s.link} target="_blank" rel="noopener noreferrer" onClick={() => haptic()}>{l.label}</a>
                    ) : (
                      <Link key={l.label} href={deskHref(l.href)} className={s.link} onClick={() => haptic()}>{l.label}</Link>
                    );
                  })}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <p className={s.helpLine}>
        Free one-on-one help: SCORE mentors (<a href="https://www.score.org" target="_blank" rel="noopener noreferrer">score.org</a>)
        or your local Small Business Development Center (<a href="https://americassbdc.org" target="_blank" rel="noopener noreferrer">americassbdc.org</a>).
      </p>
      <p className={s.footnote}>General info, not legal or tax advice.</p>
    </>
  );
}
