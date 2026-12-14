'use client';

// Idea starter: free for anyone, built for people who signed up with just an idea.
// An overview of three parts (what to charge, first 10 customers, launch checklist), one question per screen inside each.
// Signed in with a confirmed email, they can get one plan built for their exact idea (IdeaBuild.tsx); it saves here too.
// Everything saves to state.freeTools.idea as they go; the math and copy live in lib/portal/tools/idea.ts.
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/portal/Icon';
import { Button, Chip, haptic, useToast } from '@/components/portal/ui';
import { IDEA_KIND, kindName, kindOf, type Kind } from '@/lib/portal/kinds';
import { tr, useLang } from '@/lib/portal/lang';
import { usePortal } from '@/lib/portal/store';
import {
  aVisit, askMessage, checksFor, cleanWhat, countLimits, countPeople, CUSHIONS, emptyPlan, forPerson, formatHours, guessWhat, hasPriceLine,
  hoursInMinutes, MAX_PRICE, MIN_HOURS, money, parseProblem, perUnit, plural, priceFor, priceSentence, priceTooBig, readNumber,
  readPlan, slotGroups, statuses, toneLabel, TONES, unitOf, unitsForGoal, unitWord, withoutPriceLine, withPriceLine,
  type AskStatus, type CheckId, type IdeaPlan, type PriceResult, type Tone, type Unit,
} from '@/lib/portal/tools/idea';

import type { IconName } from '@/lib/portal/types';
import s from './IdeaStarter.module.css';
import { useDeskHref, useDeskLabel } from '@/components/portal/desk/DeskBase';
import { LimitNote } from '@/components/portal/desk/LimitNote';
import { BuildStep, ContextStep, PitchStep, UnlockLine, useBuildAccess, type BuildAccess, type BuildEnd } from './IdeaBuild';
import { BuiltPlanView } from './BuiltPlanView';
import type { BuiltPlan } from './builtPlan';

const STEPS = ['overview', 'idea', 'context', 'build', 'what', 'hours', 'costs', 'batchCost', 'perBatch', 'minutes', 'pay', 'price', 'people', 'ask', 'checklist'] as const;
type Step = (typeof STEPS)[number];

const isStep = (v: string | null): v is Step => STEPS.includes(v as Step);
/** Steps that lead to a built plan; once one is saved they show the overview instead. */
const BUILD_STEPS: Step[] = ['idea', 'context', 'build'];

function backOf(step: Exclude<Step, 'overview'>, product: boolean): { to: Step; label: string } {
  switch (step) {
    case 'costs': return { to: 'hours', label: tr('Hours', 'Horas') };
    case 'perBatch': return { to: 'batchCost', label: tr('Batch cost', 'Costo por tanda') };
    case 'minutes': return { to: 'perBatch', label: tr('Batch size', 'Tamaño de tanda') };
    case 'pay': return product ? { to: 'minutes', label: tr('Minutes', 'Minutos') } : { to: 'costs', label: tr('Costs', 'Costos') };
    case 'ask': return { to: 'people', label: tr('First 10', 'Primeros 10') };
    case 'context': return { to: 'idea', label: tr('Your idea', 'Tu idea') };
    case 'build': return { to: 'context', label: tr('About you', 'Sobre ti') };
    default: return { to: 'overview', label: tr('Idea starter', 'Arranca tu idea') };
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
  const deskLabel = useDeskLabel();
  const { state, update } = usePortal();
  const toast = useToast();
  const { tx } = useLang();
  const access = useBuildAccess();

  // On the sample desk the free tool still speaks as them, not as the made-up owner.
  const me = state.planRequest?.user ?? state.user;
  const kind = kindOf(me);
  const plan = readPlan(state.freeTools?.idea);
  // Only guess from a kind they picked: with nothing picked, kindOf falls back to a trade guessed from
  // a blank business name, which read as "a handyman business" to someone selling candles.
  const pickedKind = Boolean(me?.kinds?.length || me?.kind || me?.trade);
  const guess = !pickedKind || kind === IDEA_KIND ? '' : guessWhat(kindName(kind));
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
  const suggested = askMessage({ what, owner, price: plan.sharePrice ? price?.price : undefined, unit: word, tone: plan.tone });
  const shared = plan.message ?? suggested;
  const firstPriceStep: Step = product ? 'batchCost' : 'hours';

  // A skipped idea is saved as '', so only a plan that never answered opens on the question.
  const [rawStep, setStep] = useState<Step>(() => (plan.what === undefined && !guess && !plan.pitch ? 'idea' : 'overview'));
  const step: Step = plan.built && BUILD_STEPS.includes(rawStep) ? 'overview' : rawStep;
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

  // A built plan is their one free plan, so starting over clears only the written-in parts around it.
  const startOver = () => {
    const before = state.freeTools?.idea;
    const { built, builtDone, usedUp, pitch, context } = plan;
    const kept = built || usedUp ? { ...emptyPlan(), what: plan.what, built, builtDone, usedUp, pitch, context } : undefined;
    update((st) => ({ ...st, freeTools: { ...st.freeTools, idea: kept } }));
    if (!guess && !kept) go('idea');
    toast(tx('Started over', 'Empezaste de nuevo'), {
      label: tx('Undo', 'Deshacer'),
      run: () => {
        update((st) => ({ ...st, freeTools: { ...st.freeTools, idea: before } }));
        setStep('overview');
        window.history.replaceState(null, '', stepUrl('overview'));
      },
    });
  };

  const copy = async (text: string) => {
    const ok = await copyText(text);
    toast(ok ? tx('Copied', 'Copiado') : tx('Couldn’t copy. Press and hold the message to copy it.', 'No se pudo copiar. Mantén presionado el mensaje para copiarlo.'));
  };

  const savePitch = (pitch: string) => {
    save((p) => ({ ...p, pitch }));
    go('context');
  };

  const saveContext = (context: IdeaPlan['context']) => {
    save((p) => ({ ...p, context }));
    if (access === 'ready' && !plan.usedUp) go('build');
    else goUp('overview');
  };

  const onBuilt = (built: BuiltPlan) => {
    haptic();
    save((p) => ({ ...p, built, builtDone: [], usedUp: true, what: p.what || cleanWhat(built.name) }));
    goUp('overview');
  };

  // Any other end keeps the written-in plan; 'used' also shows the limit note.
  const onBuildEnd = (end: BuildEnd) => {
    if (end === 'used') save((p) => ({ ...p, usedUp: true }));
    goUp('overview');
  };

  const toggleBuilt = (i: number) =>
    save((p) => {
      const was = p.builtDone ?? [];
      return { ...p, builtDone: was.includes(i) ? was.filter((d) => d !== i) : [...was, i] };
    });

  return (
    <main className={`p-screen ${s.screen}`}>
      {step === 'overview' ? (
        <Link href={deskHref()} className="p-back" onClick={() => haptic()}>
          <Icon name="arrowLeft" size={18} />{deskLabel}
        </Link>
      ) : (
        <button type="button" className="p-back" onClick={() => goUp(backOf(step, product).to)}>
          <Icon name="arrowLeft" size={18} />{backOf(step, product).label}
        </button>
      )}

      {step === 'overview' && (
        <Overview
          plan={plan}
          access={access}
          what={what}
          priceLine={price ? `${money(price.price)} ${perUnit(word)}` : null}
          checks={checks.map((c) => c.id)}
          product={product}
          firstName={owner}
          go={(next) => go(next === 'price' && !price ? firstPriceStep : next)}
          onStartOver={startOver}
          onCopy={copy}
          onToggleBuilt={toggleBuilt}
        />
      )}

      {step === 'idea' && <PitchStep initial={plan.pitch ?? ''} onSave={savePitch} />}

      {step === 'context' && <ContextStep initial={plan.context} onSave={saveContext} />}

      {step === 'build' && (
        plan.pitch && plan.context && access === 'ready' && !plan.usedUp
          ? <BuildStep pitch={plan.pitch} context={plan.context} onBuilt={onBuilt} onEnd={onBuildEnd} />
          : <BuildBlocked access={access} onDone={() => goUp('overview')} />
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
          title={tx(`How long does one ${unit === 'hour' ? 'job' : word} take?`, `¿Cuánto tarda ${unit === 'hour' ? 'un trabajo' : aVisit(word)}?`)}
          body={tx('Your best guess, start to finish. You can change it any time.', 'Tu mejor cálculo, de principio a fin. Lo puedes cambiar cuando quieras.')}
          label={tx('Hours', 'Horas')}
          value={plan.hours}
          suffix={tx('hours', 'horas')}
          chips={['1', '2', '3', '4']}
          chipLabel={(c) => tx(`${c} hr${c === '1' ? '' : 's'}`, `${c} h`)}
          check={(v) => (v < MIN_HOURS ? tx(`At least ${MIN_HOURS} hours (15 minutes).`, `Por lo menos ${MIN_HOURS} horas (15 minutos).`) : '')}
          helper={(v) => (v >= MIN_HOURS ? hoursInMinutes(v) : '')}
          onChange={(v) => save((p) => ({ ...p, hours: v }))}
          onNext={() => go('costs')}
        />
      )}

      {step === 'costs' && (
        <NumberStep
          title={tx(`What does each ${unit === 'hour' ? 'job' : word} cost you?`, `¿Cuánto te cuesta cada ${unit === 'hour' ? 'trabajo' : word}?`)}
          body={tx('Supplies, gas, parking, anything you pay for to do it. Leave it blank if nothing.', 'Materiales, gasolina, estacionamiento, todo lo que pagas para hacerlo. Déjalo vacío si no hay nada.')}
          label={tx('Costs', 'Costos')}
          value={plan.costs}
          prefix="$"
          optional
          onChange={(v) => save((p) => ({ ...p, costs: v }))}
          onNext={() => go('pay')}
        />
      )}

      {step === 'batchCost' && (
        <NumberStep
          title={tx('What does one batch cost to make?', '¿Cuánto cuesta hacer una tanda?')}
          body={tx('Ingredients, materials and packaging for one batch. Leave it blank if nothing.', 'Ingredientes, materiales y empaque para una tanda. Déjalo vacío si no hay nada.')}
          label={tx('Cost per batch', 'Costo por tanda')}
          value={plan.batchCost}
          prefix="$"
          optional
          onChange={(v) => save((p) => ({ ...p, batchCost: v }))}
          onNext={() => go('perBatch')}
        />
      )}

      {step === 'perBatch' && (
        <NumberStep
          title={tx('How many does one batch make?', '¿Cuántas salen de una tanda?')}
          body={tx('Count the ones you can sell.', 'Cuenta las que puedes vender.')}
          label={tx('Items per batch', 'Piezas por tanda')}
          value={plan.perBatch}
          suffix={tx('items', 'piezas')}
          chips={['6', '12', '24']}
          check={(v) => (v < 1 ? tx('At least 1.', 'Por lo menos 1.') : '')}
          onChange={(v) => save((p) => ({ ...p, perBatch: v }))}
          onNext={() => go('minutes')}
        />
      )}

      {step === 'minutes' && (
        <NumberStep
          title={tx('How many minutes of your time per item?', '¿Cuántos minutos de tu tiempo por pieza?')}
          body={tx('Hands-on time for one, packing included. A batch of 12 that takes an hour is 5 minutes each.', 'El tiempo que le dedicas a una, empaque incluido. Una tanda de 12 que toma una hora son 5 minutos cada una.')}
          label={tx('Minutes per item', 'Minutos por pieza')}
          value={plan.itemMinutes}
          suffix="min"
          optional
          onChange={(v) => save((p) => ({ ...p, itemMinutes: v }))}
          onNext={() => go('pay')}
        />
      )}

      {step === 'pay' && (
        <NumberStep
          title={tx('What do you want to earn an hour?', '¿Cuánto quieres ganar por hora?')}
          body={tx('What an hour of your time is worth to you. Your number, not a market rate.', 'Lo que vale para ti una hora de tu tiempo. Tu número, no el del mercado.')}
          label={tx('Your pay per hour', 'Tu pago por hora')}
          value={plan.pay}
          prefix="$"
          suffix={tx('/ hour', '/ hora')}
          nextLabel={tx('See my price', 'Ver mi precio')}
          check={(v) => (tooBig
            ? tx(`That works out to over ${money(MAX_PRICE)} ${perUnit(word)}. Check your numbers.`, `Eso sale a más de ${money(MAX_PRICE)} ${perUnit(word)}. Revisa tus números.`)
            : v === 0 && !hasCosts
              ? tx('With no pay and no costs there’s nothing to charge. Add what an hour is worth to you.', 'Sin pago y sin costos no hay nada que cobrar. Pon lo que vale para ti una hora.')
              : '')}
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
            <h1 className="p-title-m">{tooBig ? tx('That price looks too big', 'Ese precio se ve muy grande') : tx('A few numbers first', 'Primero unos números')}</h1>
            {picker}
            <p className="p-body-2">
              {tooBig
                ? tx(`Your numbers work out to over ${money(MAX_PRICE)} ${perUnit(word)}. Check for an extra zero.`, `Tus números salen a más de ${money(MAX_PRICE)} ${perUnit(word)}. Revisa si sobra un cero.`)
                : product
                  ? tx('Four quick questions and you’ll have a price per item.', 'Cuatro preguntas rápidas y tendrás un precio por pieza.')
                  : tx('Three quick questions and you’ll have a price.', 'Tres preguntas rápidas y tendrás un precio.')}
            </p>
            <Button icon="arrowRight" onClick={() => go(firstPriceStep)}>{tooBig ? tx('Check my numbers', 'Revisar mis números') : tx('Start', 'Empezar')}</Button>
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
            toast(tx(`Marked ${name} as asked`, `${name} quedó como preguntado`), { label: tx('Undo', 'Deshacer'), run: () => setPerson(i, (x) => ({ ...x, status: 'not' })) });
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
          tone={plan.tone ?? 'friendly'}
          onTone={(tone) => {
            const before = { tone: plan.tone, message: plan.message, sharePrice: plan.sharePrice };
            // A new tone starts from its suggested text, keeping the price choice their edit had made.
            save((p) => ({ ...p, tone, message: undefined, sharePrice: p.message === undefined ? p.sharePrice : hasPriceLine(p.message) }));
            if (before.message !== undefined) {
              toast(tx('Switched tone. Your edits were replaced.', 'Cambiaste el tono. Se reemplazaron tus cambios.'), {
                label: tx('Undo', 'Deshacer'), run: () => save((p) => ({ ...p, ...before })),
              });
            }
          }}
          onEdit={(text) => save((p) => ({ ...p, message: text === suggested ? undefined : text }))}
          onSharePrice={(on, text) => save((p) => ({ ...p, sharePrice: on, message: text }))}
          onReset={() => save((p) => ({ ...p, message: undefined }))}
          onCopied={(ok) => toast(ok ? tx('Copied', 'Copiado') : tx('Couldn’t copy. Press and hold the message to copy it.', 'No se pudo copiar. Mantén presionado el mensaje para copiarlo.'))}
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
            if (allDone && !plan.done.includes(id)) toast(tx('All done. You’re ready to open.', 'Todo listo. Ya puedes abrir.'));
          }}
          onPrice={() => go(price ? 'price' : firstPriceStep)}
        />
      )}
    </main>
  );
}

/** Reached the build step without a way to build (reload, signed out, keys missing): back to the overview. */
function BuildBlocked({ access, onDone }: { access: BuildAccess; onDone: () => void }) {
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });
  useEffect(() => {
    if (access !== 'checking') done.current();
  }, [access]);
  return null;
}

function Overview({ plan, access, what, priceLine, checks, product, firstName, go, onStartOver, onCopy, onToggleBuilt }: {
  plan: IdeaPlan; access: BuildAccess; what: string; priceLine: string | null; checks: CheckId[]; product: boolean; firstName: string;
  go: (s: Step) => void; onStartOver: () => void; onCopy: (text: string) => void; onToggleBuilt: (i: number) => void;
}) {
  const { tx } = useLang();
  const people = countPeople(plan);
  const numbers = product ? [plan.batchCost, plan.perBatch, plan.itemMinutes, plan.pay] : [plan.hours, plan.costs, plan.pay];
  const filled = numbers.filter((v) => readNumber(v).ok).length;
  const done = plan.done.filter((id) => checks.includes(id)).length;
  const parts: { step: Step; icon: IconName; title: string; line: string; progress: number }[] = [
    {
      step: 'price', icon: 'dollar', title: tx('What to charge', 'Cuánto cobrar'),
      line: priceLine ?? tx('Work it out from your own numbers', 'Calcúlalo con tus propios números'),
      progress: priceLine ? 1 : filled / numbers.length,
    },
    {
      step: 'people', icon: 'users', title: tx('First 10 customers', 'Primeros 10 clientes'),
      line: people.named === 0
        ? tx('Ten people you could ask, and what to say', 'Diez personas a quienes preguntar, y qué decirles')
        : tx(
          `${people.named} named · ${people.asked} asked · ${people.yes} said yes`,
          `${people.named} con nombre · ${people.asked} preguntados · ${people.yes} dijeron que sí`,
        ),
      progress: (people.named + people.asked + people.yes) / 30,
    },
    {
      step: 'checklist', icon: 'check', title: tx('Launch checklist', 'Lista para abrir'),
      line: done === 0 ? tx(`${checks.length} small steps to open`, `${checks.length} pasos pequeños para abrir`) : tx(`${done} of ${checks.length} done`, `${done} de ${checks.length} listos`),
      progress: done / checks.length,
    },
  ];
  const started = priceLine !== null || people.named > 0 || plan.done.length > 0 || filled > 0;
  const buildFrom: Step = plan.pitch && plan.context ? 'build' : plan.pitch ? 'context' : 'idea';

  return (
    <>
      <header className="p-page-header">
        <span className="p-eyebrow">{tx('Idea starter · Free', 'Arranca tu idea · Gratis')}</span>
        <h1 className="p-title">
          {plan.built
            ? firstName ? tx(`${firstName}, here’s your plan`, `${firstName}, aquí está tu plan`) : tx('Here’s your plan', 'Aquí está tu plan')
            : firstName ? tx(`${firstName}, let’s get it going`, `${firstName}, vamos a arrancar`) : tx('Let’s get it going', 'Vamos a arrancar')}
        </h1>
        {!plan.built && <p className="p-body-2">{tx('Three parts, any order. It all saves as you go.', 'Tres partes, en el orden que quieras. Todo se guarda solo.')}</p>}
        <button type="button" className={s.idea} onClick={() => go('what')}>
          {what ? <>{tx('I’m starting', 'Estoy empezando')} <strong>{what}</strong></> : <strong>{tx('Add your idea', 'Agrega tu idea')}</strong>}
          <span aria-hidden="true">·</span> <span className={s.ideaChange}>{what ? tx('change', 'cambiar') : tx('add', 'agregar')}</span>
        </button>
      </header>

      {plan.built ? (
        <>
          <BuiltPlanView plan={plan.built} done={plan.builtDone ?? []} onToggle={onToggleBuilt} onCopy={onCopy} onTrack={() => go('people')} />
          <LimitNote feature="idea" />
          <div className="p-section-head"><h2 className="p-section-title">{tx('Work it out yourself', 'Hazlo a tu manera')}</h2></div>
        </>
      ) : plan.usedUp ? (
        <div className={s.buildSlot}><LimitNote feature="idea" /></div>
      ) : access === 'signin' ? (
        <div className={s.buildSlot}><UnlockLine /></div>
      ) : access === 'ready' ? (
        <button type="button" className={`${s.part} ${s.buildCard}`} onClick={() => go(buildFrom)}>
          <span className={s.partIcon}><Icon name="sparkle" size={22} /></span>
          <span className={s.partMain}>
            <span className={s.partTitle}>{tx('A plan made for your exact idea', 'Un plan hecho para tu idea exacta')}</span>
            <span className={s.partLine}>{tx('Tell us the idea and your week. One free plan, yours to keep.', 'Cuéntanos la idea y tu semana. Un plan gratis, para quedártelo.')}</span>
          </span>
          <Icon name="chevronRight" size={18} />
        </button>
      ) : null}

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

      <p className={s.jackLine}>{tx('Once you’re booked, Jack handles the texts so you can do the work.', 'Cuando tengas clientes, Jack se encarga de los mensajes para que tú hagas el trabajo.')}</p>

      {started && (
        <div className={s.outs}>
          <Button variant="ghost" small icon="undo" onClick={onStartOver}>{tx('Start over', 'Empezar de nuevo')}</Button>
        </div>
      )}

      <p className={s.footnote}>{tx('General info, not legal or tax advice.', 'Información general, no es asesoría legal ni de impuestos.')}</p>
    </>
  );
}

function WhatStep({ initial, onSave, onSkip }: { initial: string; onSave: (what: string) => void; onSkip: () => void }) {
  const { tx } = useLang();
  const [value, setValue] = useState(initial);
  const ready = cleanWhat(value) !== '';
  return (
    <>
      <header className="p-page-header">
        <span className="p-eyebrow">{tx('Idea starter · Free', 'Arranca tu idea · Gratis')}</span>
        <h1 className="p-title">{tx('What’s the idea?', '¿Cuál es la idea?')}</h1>
        <p className="p-body-2">{tx('Finish the sentence. A few words is plenty.', 'Termina la frase. Con unas palabras basta.')}</p>
      </header>
      <form className={s.fields} onSubmit={(e) => { e.preventDefault(); if (ready) onSave(value); }}>
        <label className={s.field}>
          <span className={s.fieldLabel}>{tx('I’m starting…', 'Estoy empezando…')}</span>
          <input
            className="p-field"
            value={value}
            placeholder={tx('a dog walking business', 'un negocio de paseo de perros')}
            maxLength={80}
            autoComplete="off"
            autoFocus
            onChange={(e) => setValue(e.target.value)}
          />
        </label>
        <Button type="submit" block icon="check" disabled={!ready}>{tx('That’s it', 'Eso es')}</Button>
      </form>
      <div className={s.outs}>
        <Button variant="ghost" small onClick={onSkip}>{tx('Skip for now', 'Saltar por ahora')}</Button>
      </div>
    </>
  );
}

function NumberStep({
  title, body, label, value, prefix, suffix, chips, chipLabel, optional, check, helper, nextLabel, onChange, onNext,
}: {
  title: string; body: string; label: string; value: string; prefix?: string; suffix?: string;
  chips?: string[]; chipLabel?: (c: string) => string; optional?: boolean; nextLabel?: string;
  /** A problem with an otherwise valid number, or ''. */
  check?: (v: number) => string;
  helper?: (v: number) => string;
  onChange: (v: string) => void; onNext: () => void;
}) {
  const { tx } = useLang();
  const parsed = readNumber(value);
  const problem = parsed.ok ? check?.(parsed.value) ?? '' : parseProblem(parsed.reason);
  const ready = parsed.ok ? !problem : optional && parsed.reason === 'empty';
  const help = parsed.ok && !problem ? helper?.(parsed.value) : '';
  return (
    <>
      <header className="p-page-header">
        <span className="p-eyebrow">{tx('What to charge', 'Cuánto cobrar')}</span>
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
        <Button type="submit" block icon="arrowRight" disabled={!ready}>{nextLabel ?? tx('Next', 'Siguiente')}</Button>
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
  const { tx } = useLang();
  const options: Unit[] = kind.visit === 'job' ? ['job', 'hour', 'item'] : ['kind', 'job', 'hour', 'item'];
  return (
    <div className={s.units} role="group" aria-label={tx('Price per', 'Precio por')}>
      <span className={s.unitsLabel}>{tx('Price per', 'Precio por')}</span>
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
  const { tx } = useLang();
  const { week, source } = price;
  const { max, step } = countLimits(price.unit);
  const payLine = source.kind === 'item'
    ? `${cents(price.workHours * 60)} min × ${money(price.pay)}/${tx('hr', 'h')}`
    : `${formatHours(price.workHours)} × ${money(price.pay)}`;
  const costLine = source.kind === 'item'
    ? ` · ${money(source.batchCost)} ÷ ${source.perBatch}`
    : source.kind === 'hour' ? ` · ${money(source.jobCosts)} ${tx('over', 'en')} ${formatHours(source.jobHours)}` : '';
  const monthly = unitsForGoal(price, goal);
  return (
    <>
      <header className="p-page-header">
        <span className="p-eyebrow">{tx('What to charge', 'Cuánto cobrar')}</span>
        <h1 className="p-title-m">{tx('Here’s your price', 'Aquí está tu precio')}</h1>
      </header>

      {picker}

      <div className={s.card}>
        <span className={s.cardLabel}>{tx('Charge about', 'Cobra más o menos')}</span>
        <span className={s.bigPrice}>{money(price.price)}<small> {perUnit(word)}</small></span>
        <dl className={s.math}>
          <div><dt>{tx('Your pay', 'Tu pago')} · {payLine}</dt><dd>{money(cents(price.time))}</dd></div>
          {cushion > 0 && <div><dt>+ {tx('Cushion', 'Colchón')} · {Math.round(cushion * 100)}%</dt><dd>{money(cents(price.cushion))}</dd></div>}
          <div><dt>+ {tx('Costs', 'Costos')}{costLine}</dt><dd>{money(cents(price.costs))}</dd></div>
          {price.price !== cents(price.exact) && <div><dt>{tx('Adds up to', 'Suma')}</dt><dd>{money(cents(price.exact))}</dd></div>}
          <div className={s.mathRound}>
            <dt>{price.price !== cents(price.exact) ? tx('Rounded up', 'Redondeado hacia arriba') : tx('Your price', 'Tu precio')}</dt><dd>{money(price.price)}</dd>
          </div>
        </dl>
      </div>

      <section className="p-section">
        <div className="p-section-head"><h2 className="p-section-title">{tx('Cushion', 'Colchón')}</h2></div>
        <Segmented
          label={tx('Cushion', 'Colchón')}
          options={CUSHIONS.map((c) => ({ id: String(c), label: c === 0 ? tx('None', 'Nada') : `${Math.round(c * 100)}%` }))}
          value={String(cushion)}
          onChange={(c) => onCushion(Number(c))}
        />
        <p className={`p-small ${s.hint}`}>
          {tx(
            'Extra on top of your pay for slow weeks, taxes and no-shows, since not every hour gets paid.',
            'Un extra sobre tu pago para semanas flojas, impuestos y clientes que no llegan, porque no todas las horas se pagan.',
          )}
        </p>
        <p className={`p-small ${s.hint}`}>
          {tx(
            'If you work for yourself, you pay self-employment tax of 15.3% on most of your profit, on top of income tax. A cushion of 20–30% helps cover it.',
            'Si trabajas por tu cuenta, pagas un impuesto de autoempleo del 15.3% sobre casi toda tu ganancia, además del impuesto sobre la renta. Un colchón de 20–30% ayuda a cubrirlo.',
          )}{' '}
          <a
            className={s.inlineLink}
            href="https://www.irs.gov/businesses/small-businesses-self-employed/self-employment-tax-social-security-and-medicare-taxes"
            target="_blank"
            rel="noopener noreferrer"
          >
            {tx('IRS: self-employment tax', 'IRS: impuesto de autoempleo (en inglés)')}
          </a>
        </p>
      </section>

      <section className="p-section">
        <div className="p-section-head"><h2 className="p-section-title">{tx('A week at this price', 'Una semana a este precio')}</h2></div>
        <div className={s.week}>
          <div className={s.stepper}>
            <button type="button" aria-label={tx('Fewer', 'Menos')} disabled={week.count <= 1} onClick={() => { haptic(); onCount(Math.max(1, week.count - step)); }}>−</button>
            <span><strong>{week.count}</strong> {plural(word, week.count)}</span>
            <button type="button" aria-label={tx('More', 'Más')} disabled={week.count >= max} onClick={() => { haptic(); onCount(week.count + step); }}>+</button>
          </div>
          <dl className={s.math}>
            <div><dt>{tx('Coming in', 'Entra')}</dt><dd>{money(cents(week.income))}</dd></div>
            <div><dt>{tx('After costs, before taxes', 'Después de costos, antes de impuestos')}</dt><dd>{money(cents(week.afterCosts))}</dd></div>
            {price.unit !== 'hour' && <div><dt>{tx('Work', 'Trabajo')}</dt><dd>{formatHours(week.hours)}</dd></div>}
          </dl>
          {monthly !== null && <GoalLine goal={goal} count={monthly} word={word} onGoal={onGoal} />}
        </div>
      </section>

      {price.notes.length > 0 && (
        <ul className={s.notes}>
          {price.notes.map((n) => <li key={n}><Icon name="alert" size={15} />{n}</li>)}
        </ul>
      )}

      <p className={`p-small ${s.hint}`}>
        {tx(
          'This comes from your numbers only. Before you settle, ask a couple of people what they’ve paid for something similar.',
          'Esto sale solo de tus números. Antes de decidir, pregúntale a un par de personas cuánto han pagado por algo parecido.',
        )}
      </p>

      <div className={s.actions}>
        <Button block icon="check" onClick={onDone}>{tx('Looks good', 'Se ve bien')}</Button>
        <Button block variant="secondary" icon="edit" onClick={onEdit}>{tx('Change my numbers', 'Cambiar mis números')}</Button>
      </div>
    </>
  );
}

/** "To make $500 a month you'd need about N jobs a month." The goal is tap-to-change. */
function GoalLine({ goal, count, word, onGoal }: { goal: number; count: number; word: string; onGoal: (n: number) => void }) {
  const { tx, locale } = useLang();
  const [draft, setDraft] = useState<string | null>(null);
  const parsed = draft === null ? null : readNumber(draft);
  const valid = parsed?.ok && parsed.value >= 1;
  const commit = () => {
    if (parsed?.ok && parsed.value >= 1) onGoal(Math.round(parsed.value));
    setDraft(null);
  };
  return (
    <p className={s.goal}>
      {tx('To make', 'Para ganar')}{' '}
      {draft === null ? (
        <button type="button" className={s.goalAmount} aria-label={tx(`Monthly goal ${money(goal)}. Tap to change.`, `Meta mensual ${money(goal)}. Toca para cambiarla.`)} onClick={() => { haptic(); setDraft(String(goal)); }}>
          {money(goal)}
        </button>
      ) : (
        <span className={s.goalEdit}>
          $<input
            value={draft}
            inputMode="numeric"
            maxLength={7}
            autoFocus
            aria-label={tx('Monthly goal in dollars', 'Meta mensual en dólares')}
            aria-invalid={valid ? undefined : true}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setDraft(null); }}
          />
        </span>
      )}{' '}
      {tx('a month you’d need about', 'al mes necesitarías unos')} <strong>{count.toLocaleString(locale)} {plural(word, count)}</strong> {tx('a month.', 'al mes.')}
    </p>
  );
}

function PeopleStep({ plan, message, onName, onStatus, onTexted, onAsk }: {
  plan: IdeaPlan; message: string;
  onName: (i: number, name: string) => void; onStatus: (i: number, status: AskStatus) => void;
  onTexted: (i: number, name: string) => void; onAsk: () => void;
}) {
  const { tx } = useLang();
  const count = countPeople(plan);
  return (
    <>
      <header className="p-page-header">
        <span className="p-eyebrow">{tx('First 10 customers', 'Primeros 10 clientes')}</span>
        <h1 className="p-title-m">{tx('Who could be your first 10?', '¿Quiénes podrían ser tus primeros 10?')}</h1>
        <p className="p-body-2">{tx('First names are enough. Here’s who to think of.', 'Con el nombre basta. Aquí te damos ideas de a quién.')}</p>
        <span className={s.tally}>{tx(`${count.named} of 10 named · ${count.yes} said yes`, `${count.named} de 10 con nombre · ${count.yes} dijeron que sí`)}</span>
      </header>

      {slotGroups().map((group, g) => (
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
                      aria-label={tx(`Person ${i + 1}: ${prompt}`, `Persona ${i + 1}: ${prompt}`)}
                      maxLength={40}
                      autoCapitalize="words"
                      autoComplete="off"
                      onChange={(e) => onName(i, e.target.value)}
                    />
                    {name && (
                      <a
                        className={s.slotText}
                        href={sms}
                        aria-label={tx(`Text ${name}`, `Mandar mensaje a ${name}`)}
                        onClick={() => { haptic(); if (person.status === 'not') onTexted(i, name); }}
                      >
                        <Icon name="message" size={19} />
                      </a>
                    )}
                  </div>
                  {name && (
                    <div className={s.statuses} role="radiogroup" aria-label={tx(`How it went with ${name}`, `Cómo te fue con ${name}`)}>
                      {statuses().map((st) => (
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
        <Button block icon="message" onClick={onAsk}>{tx('What to say', 'Qué decir')}</Button>
      </div>
    </>
  );
}

function AskStep({ what, text, edited, price, priceLine, sharePrice, tone, onTone, onEdit, onSharePrice, onReset, onCopied, onFixIdea }: {
  what: string; text: string; edited: boolean; price?: number; priceLine: string; sharePrice: boolean;
  tone: Tone; onTone: (tone: Tone) => void;
  onEdit: (text: string) => void; onSharePrice: (on: boolean, text: string | undefined) => void; onReset: () => void;
  onCopied: (ok: boolean) => void; onFixIdea: () => void;
}) {
  const { lang, tx } = useLang();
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
        <span className="p-eyebrow">{tx('First 10 customers', 'Primeros 10 clientes')}</span>
        <h1 className="p-title-m">{tx('Here’s your message', 'Aquí está tu mensaje')}</h1>
        <p className="p-body-2">{tx('Edit it once here. Each Text button on your list adds that person’s name.', 'Edítalo una vez aquí. Cada botón de mensaje en tu lista le pone el nombre de esa persona.')}</p>
      </header>

      <div className={s.tones} role="radiogroup" aria-label={tx('Tone of your message', 'Tono de tu mensaje')}>
        {TONES.map((t) => (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={tone === t}
            onClick={() => { if (t === tone) return; haptic(); onTone(t); }}
          >
            {toneLabel(t, lang)}
          </button>
        ))}
      </div>

      {!what && (
        <button type="button" className={s.idea} onClick={onFixIdea}>
          <strong>{tx('Add your idea', 'Agrega tu idea')}</strong> <span aria-hidden="true">·</span> <span className={s.ideaChange}>{tx('so the message says what it is', 'para que el mensaje diga qué es')}</span>
        </button>
      )}

      {price !== undefined && price > 0 && (
        <div className={s.chips}>
          <Chip picked={included && !stale} onClick={togglePrice}>
            {stale ? tx('Update my price', 'Actualizar mi precio') : included ? tx('Price included', 'Precio incluido') : tx('Include my price', 'Incluir mi precio')} · {money(price)}
          </Chip>
        </div>
      )}

      <div className={s.card}>
        <textarea
          className={s.message}
          value={text}
          onChange={(e) => onEdit(e.target.value)}
          aria-label={tx('Your message. Tap to edit.', 'Tu mensaje. Toca para editarlo.')}
          rows={Math.max(4, text.split('\n').length + Math.ceil(text.length / 34))}
          spellCheck
        />
        <span className={s.editHint}>
          <Icon name="edit" size={13} />{edited ? tx('Edited and saved', 'Editado y guardado') : tx('Tap the message to edit it', 'Toca el mensaje para editarlo')}
          {edited && <button type="button" className={s.reset} onClick={() => { haptic(); onReset(); }}>{tx('Reset to suggested', 'Volver al sugerido')}</button>}
        </span>
      </div>

      <div className={s.actions}>
        <Button block icon="copy" onClick={async () => onCopied(await copyText(text))}>{tx('Copy', 'Copiar')}</Button>
        <a className="p-btn p-btn--secondary" href={sms} onClick={() => haptic()}><Icon name="message" size={19} />{tx('Text it', 'Por mensaje')}</a>
      </div>
    </>
  );
}

function ChecklistStep({ checks, done, priceLine, onToggle, onPrice }: {
  checks: ReturnType<typeof checksFor>; done: CheckId[]; priceLine: string | null; onToggle: (id: CheckId) => void; onPrice: () => void;
}) {
  const deskHref = useDeskHref();
  const { tx } = useLang();
  const doneCount = checks.filter((c) => done.includes(c.id)).length;
  return (
    <>
      <header className="p-page-header">
        <span className="p-eyebrow">{tx('Launch checklist', 'Lista para abrir')}</span>
        <h1 className="p-title-m">{tx('Ready to open?', '¿Todo listo para abrir?')}</h1>
        <p className="p-body-2">{tx('Small steps. Tick them off as you go.', 'Pasos pequeños. Márcalos conforme avanzas.')}</p>
        <span className={s.tally}>{tx(`${doneCount} of ${checks.length} done`, `${doneCount} de ${checks.length} listos`)}</span>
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
                    {c.id === 'prices' && priceLine ? tx(`Yours so far: ${priceLine}. `, `El tuyo por ahora: ${priceLine}. `) : ''}{c.line}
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
        {tx('Free one-on-one help: SCORE mentors', 'Ayuda personal gratis: mentores de SCORE')} (<a href="https://www.score.org" target="_blank" rel="noopener noreferrer">score.org</a>)
        {' '}{tx('or your local Small Business Development Center', 'o tu Centro de Desarrollo de Pequeños Negocios (SBDC) local')} (<a href="https://americassbdc.org" target="_blank" rel="noopener noreferrer">americassbdc.org</a>).
      </p>
      <p className={s.footnote}>{tx('General info, not legal or tax advice.', 'Información general, no es asesoría legal ni de impuestos.')}</p>
    </>
  );
}
