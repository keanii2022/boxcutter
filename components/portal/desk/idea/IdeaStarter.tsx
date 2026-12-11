'use client';

// Idea starter: free for anyone, built for people who signed up with just an idea.
// An overview of three parts (what to charge, first 10 customers, launch checklist), one question per screen inside each.
// Everything saves to state.freeTools.idea as they go; the math and copy live in lib/portal/tools/idea.ts.
import Link from 'next/link';
import { useState } from 'react';
import { Icon } from '@/components/portal/Icon';
import { Button, Chip, haptic, useToast } from '@/components/portal/ui';
import { customKind, IDEA_KIND, kindByLabel, type Kind } from '@/lib/portal/kinds';
import { usePortal } from '@/lib/portal/store';
import {
  askMessage, aVisit, CHECKS, cleanWhat, countPeople, CUSHIONS, formatHours, guessWhat, MAX_JOBS, money, PARSE_PROBLEM, priceFor,
  readNumber, readPlan, SLOT_GROUPS, STATUSES, type AskStatus, type CheckId, type IdeaPlan,
} from '@/lib/portal/tools/idea';
import { tradeOf } from '@/lib/portal/trades';
import type { IconName, PortalUser, Trade } from '@/lib/portal/types';
import s from './IdeaStarter.module.css';

type Step = 'overview' | 'what' | 'hours' | 'costs' | 'pay' | 'price' | 'people' | 'ask' | 'checklist';

const BACK: Record<Exclude<Step, 'overview'>, { to: Step; label: string }> = {
  what: { to: 'overview', label: 'Idea starter' },
  hours: { to: 'overview', label: 'Idea starter' },
  costs: { to: 'hours', label: 'Hours' },
  pay: { to: 'costs', label: 'Costs' },
  price: { to: 'overview', label: 'Idea starter' },
  people: { to: 'overview', label: 'Idea starter' },
  ask: { to: 'people', label: 'First 10' },
  checklist: { to: 'overview', label: 'Idea starter' },
};

// Same fallback as the Reply helper: the portal's guessed trade stands in when they never picked a kind.
const TRADE_KIND: Record<Trade, string> = { groomer: 'Pet grooming', cleaner: 'House cleaning', landscaper: 'Landscaping', handyman: 'Handyman' };

function kindOf(user: PortalUser | null): Kind {
  if (user?.kind) return kindByLabel(user.kind) ?? customKind(user.kind);
  return kindByLabel(TRADE_KIND[tradeOf(user)]) ?? customKind('General');
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function IdeaStarter() {
  const { state, update } = usePortal();
  const toast = useToast();

  // On the sample desk the free tool still speaks as them, not as the made-up owner.
  const me = state.planRequest?.user ?? state.user;
  const kind = kindOf(me);
  const plan = readPlan(state.freeTools?.idea);
  const guess = kind === IDEA_KIND ? '' : guessWhat(kind.label);
  const what = plan.what ?? guess;
  const price = priceFor(plan);
  const costs = readNumber(plan.costs);
  const hasCosts = costs.ok && costs.value > 0;

  const [step, setStep] = useState<Step>(() => (what ? 'overview' : 'what'));

  const go = (next: Step) => {
    haptic();
    setStep(next);
    window.scrollTo({ top: 0 });
  };

  const save = (change: (p: IdeaPlan) => IdeaPlan) =>
    update((st) => ({ ...st, freeTools: { ...st.freeTools, idea: change(readPlan(st.freeTools?.idea)) } }));

  const startOver = () => {
    const before = state.freeTools?.idea;
    update((st) => ({ ...st, freeTools: { ...st.freeTools, idea: undefined } }));
    go(guess ? 'overview' : 'what');
    toast('Started over', {
      label: 'Undo',
      run: () => {
        update((st) => ({ ...st, freeTools: { ...st.freeTools, idea: before } }));
        setStep('overview');
      },
    });
  };

  return (
    <main className={`p-screen ${s.screen}`}>
      {step === 'overview' ? (
        <Link href="/portal/desk" className="p-back" onClick={() => haptic()}>
          <Icon name="arrowLeft" size={18} />Desk
        </Link>
      ) : (
        <button type="button" className="p-back" onClick={() => go(BACK[step].to)}>
          <Icon name="arrowLeft" size={18} />{BACK[step].label}
        </button>
      )}

      {step === 'overview' && (
        <Overview
          plan={plan}
          what={what}
          price={price?.price ?? null}
          visit={kind.visit}
          firstName={me?.firstName ?? ''}
          go={go}
          onStartOver={startOver}
        />
      )}

      {step === 'what' && (
        <WhatStep
          initial={what}
          onSave={(next) => { save((p) => ({ ...p, what: cleanWhat(next) })); go('overview'); }}
          onSkip={() => { save((p) => ({ ...p, what: p.what ?? '' })); go('overview'); }}
        />
      )}

      {step === 'hours' && (
        <NumberStep
          title="How long does one job take?"
          body="Your best guess, start to finish. You can change it any time."
          label="Hours per job"
          value={plan.hours}
          suffix="hours"
          chips={['1', '2', '3', '4']}
          chipLabel={(c) => `${c} hr${c === '1' ? '' : 's'}`}
          zeroProblem="A job takes some time. Try 0.5 for half an hour."
          onChange={(v) => save((p) => ({ ...p, hours: v }))}
          onNext={() => go('costs')}
        />
      )}

      {step === 'costs' && (
        <NumberStep
          title="What does each job cost you?"
          body="Supplies, gas, parking, anything you pay for to do one job. Leave it blank if nothing."
          label="Costs per job"
          value={plan.costs}
          prefix="$"
          optional
          onChange={(v) => save((p) => ({ ...p, costs: v }))}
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
          zeroProblem={hasCosts ? undefined : 'With no pay and no costs there’s nothing to charge. Add what an hour is worth to you.'}
          onChange={(v) => save((p) => ({ ...p, pay: v }))}
          onNext={() => go('price')}
        />
      )}

      {step === 'price' && (
        price ? (
          <PriceStep
            price={price}
            cushion={plan.cushion}
            visit={kind.visit}
            onCushion={(c) => save((p) => ({ ...p, cushion: c }))}
            onJobs={(n) => save((p) => ({ ...p, jobsPerWeek: n }))}
            onEdit={() => go('hours')}
            onDone={() => go('overview')}
          />
        ) : (
          <div className={s.empty}>
            <h1 className="p-title-m">A few numbers first</h1>
            <p className="p-body-2">Three quick questions and you’ll have a price.</p>
            <Button icon="arrowRight" onClick={() => go('hours')}>Start</Button>
          </div>
        )
      )}

      {step === 'people' && (
        <PeopleStep
          plan={plan}
          what={what}
          owner={me?.firstName ?? ''}
          price={plan.sharePrice ? price?.price : undefined}
          visit={kind.visit}
          onName={(i, name) => save((p) => ({ ...p, people: p.people.map((x, j) => (j === i ? { ...x, name } : x)) }))}
          onStatus={(i, status) => save((p) => ({ ...p, people: p.people.map((x, j) => (j === i ? { ...x, status } : x)) }))}
          onTexted={(i, name) => {
            save((p) => ({ ...p, people: p.people.map((x, j) => (j === i ? { ...x, status: 'asked' } : x)) }));
            toast(`Marked ${name} as asked`, {
              label: 'Undo',
              run: () => save((p) => ({ ...p, people: p.people.map((x, j) => (j === i ? { ...x, status: 'not' } : x)) })),
            });
          }}
          onAsk={() => go('ask')}
        />
      )}

      {step === 'ask' && (
        <AskStep
          what={what}
          owner={me?.firstName ?? ''}
          price={price?.price}
          sharePrice={plan.sharePrice}
          visit={kind.visit}
          onSharePrice={(on) => save((p) => ({ ...p, sharePrice: on }))}
          onCopied={(ok) => toast(ok ? 'Copied' : 'Couldn’t copy. Press and hold the message to copy it.')}
          onFixIdea={() => go('what')}
        />
      )}

      {step === 'checklist' && (
        <ChecklistStep
          done={plan.done}
          price={price?.price ?? null}
          visit={kind.visit}
          onToggle={(id) => {
            const next = plan.done.includes(id) ? plan.done.filter((d) => d !== id) : [...plan.done, id];
            save((p) => ({ ...p, done: next }));
            if (next.length === CHECKS.length && !plan.done.includes(id)) toast('All done. You’re ready to open.');
          }}
          onPrice={() => go(price ? 'price' : 'hours')}
        />
      )}
    </main>
  );
}

function Overview({ plan, what, price, visit, firstName, go, onStartOver }: {
  plan: IdeaPlan; what: string; price: number | null; visit: string; firstName: string;
  go: (s: Step) => void; onStartOver: () => void;
}) {
  const people = countPeople(plan);
  const filled = [plan.hours, plan.costs, plan.pay].filter((v) => readNumber(v).ok).length;
  const parts: { step: Step; icon: IconName; title: string; line: string; progress: number }[] = [
    {
      step: 'price', icon: 'dollar', title: 'What to charge',
      line: price !== null ? `${money(price)} ${aVisit(visit)}` : 'Work it out from your own numbers',
      progress: price !== null ? 1 : filled / 3,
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
      line: plan.done.length === 0 ? 'Seven small steps to open' : `${plan.done.length} of ${CHECKS.length} done`,
      progress: plan.done.length / CHECKS.length,
    },
  ];
  const started = price !== null || people.named > 0 || plan.done.length > 0 || filled > 0;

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
            onClick={() => go(part.step === 'price' && price === null ? 'hours' : part.step)}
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
  title, body, label, value, prefix, suffix, chips, chipLabel, optional, zeroProblem, nextLabel = 'Next', onChange, onNext,
}: {
  title: string; body: string; label: string; value: string; prefix?: string; suffix?: string;
  chips?: string[]; chipLabel?: (c: string) => string; optional?: boolean; zeroProblem?: string; nextLabel?: string;
  onChange: (v: string) => void; onNext: () => void;
}) {
  const parsed = readNumber(value);
  const problem = parsed.ok ? (parsed.value === 0 && zeroProblem ? zeroProblem : '') : PARSE_PROBLEM[parsed.reason];
  const ready = parsed.ok ? !problem : optional && parsed.reason === 'empty';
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

function PriceStep({ price, cushion, visit, onCushion, onJobs, onEdit, onDone }: {
  price: NonNullable<ReturnType<typeof priceFor>>; cushion: number; visit: string;
  onCushion: (c: number) => void; onJobs: (n: number) => void; onEdit: () => void; onDone: () => void;
}) {
  const { week } = price;
  return (
    <>
      <header className="p-page-header">
        <span className="p-eyebrow">What to charge</span>
        <h1 className="p-title-m">Here’s your price</h1>
      </header>

      <div className={s.card}>
        <span className={s.cardLabel}>Charge about</span>
        <span className={s.bigPrice}>{money(price.price)}<small> {aVisit(visit)}</small></span>
        <dl className={s.math}>
          <div><dt>Your time · {formatHours(price.hours)} × {money(price.pay)}</dt><dd>{money(Math.round(price.time * 100) / 100)}</dd></div>
          {cushion > 0 && <div><dt>Cushion · {Math.round(cushion * 100)}%</dt><dd>{money(Math.round(price.cushion * 100) / 100)}</dd></div>}
          <div><dt>Costs</dt><dd>{money(price.costs)}</dd></div>
          {price.price !== price.exact && <div className={s.mathRound}><dt>Rounded up</dt><dd>{money(price.price)}</dd></div>}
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
      </section>

      <section className="p-section">
        <div className="p-section-head"><h2 className="p-section-title">A week at this price</h2></div>
        <div className={s.week}>
          <div className={s.stepper}>
            <button type="button" aria-label="Fewer" disabled={week.jobs <= 1} onClick={() => { haptic(); onJobs(week.jobs - 1); }}>−</button>
            <span><strong>{week.jobs}</strong> {visit}{week.jobs === 1 ? '' : 's'}</span>
            <button type="button" aria-label="More" disabled={week.jobs >= MAX_JOBS} onClick={() => { haptic(); onJobs(week.jobs + 1); }}>+</button>
          </div>
          <dl className={s.math}>
            <div><dt>Coming in</dt><dd>{money(week.income)}</dd></div>
            <div><dt>After costs, before taxes</dt><dd>{money(Math.round(week.afterCosts * 100) / 100)}</dd></div>
            <div><dt>Work</dt><dd>{formatHours(week.hours)}</dd></div>
          </dl>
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

function PeopleStep({ plan, what, owner, price, visit, onName, onStatus, onTexted, onAsk }: {
  plan: IdeaPlan; what: string; owner: string; price?: number; visit: string;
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
              const sms = `sms:?&body=${encodeURIComponent(askMessage({ what, owner, name, price, visit }))}`;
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

function AskStep({ what, owner, price, sharePrice, visit, onSharePrice, onCopied, onFixIdea }: {
  what: string; owner: string; price?: number; sharePrice: boolean; visit: string;
  onSharePrice: (on: boolean) => void; onCopied: (ok: boolean) => void; onFixIdea: () => void;
}) {
  const written = askMessage({ what, owner, price: sharePrice ? price : undefined, visit });
  const [edited, setEdited] = useState<{ from: string; text: string } | null>(null);
  // An edit only sticks to the message it was made on; flipping the price line rewrites it.
  const text = edited?.from === written ? edited.text : written;
  const sms = `sms:?&body=${encodeURIComponent(text)}`;

  return (
    <>
      <header className="p-page-header">
        <span className="p-eyebrow">First 10 customers</span>
        <h1 className="p-title-m">Here’s your message</h1>
        <p className="p-body-2">Send it to each person yourself. It reads better with their name at the top.</p>
      </header>

      {!what && (
        <button type="button" className={s.idea} onClick={onFixIdea}>
          <strong>Add your idea</strong> <span aria-hidden="true">·</span> <span className={s.ideaChange}>so the message says what it is</span>
        </button>
      )}

      {price !== undefined && price > 0 && (
        <div className={s.chips}>
          <Chip picked={sharePrice} onClick={() => onSharePrice(!sharePrice)}>
            {sharePrice ? 'Price included' : 'Include my price'} · {money(price)}
          </Chip>
        </div>
      )}

      <div className={s.card}>
        <textarea
          className={s.message}
          value={text}
          onChange={(e) => setEdited({ from: written, text: e.target.value })}
          aria-label="Your message. Tap to edit."
          rows={Math.max(4, text.split('\n').length + Math.ceil(text.length / 34))}
          spellCheck
        />
        <span className={s.editHint}><Icon name="edit" size={13} />{edited?.from === written ? 'Edited' : 'Tap the message to edit it'}</span>
      </div>

      <div className={s.actions}>
        <Button block icon="copy" onClick={async () => onCopied(await copyText(text))}>Copy</Button>
        <a className="p-btn p-btn--secondary" href={sms} onClick={() => haptic()}><Icon name="message" size={19} />Text it</a>
      </div>
    </>
  );
}

function ChecklistStep({ done, price, visit, onToggle, onPrice }: {
  done: CheckId[]; price: number | null; visit: string; onToggle: (id: CheckId) => void; onPrice: () => void;
}) {
  return (
    <>
      <header className="p-page-header">
        <span className="p-eyebrow">Launch checklist</span>
        <h1 className="p-title-m">Ready to open?</h1>
        <p className="p-body-2">Small steps. Tick them off as you go.</p>
        <span className={s.tally}>{done.length} of {CHECKS.length} done</span>
      </header>
      <ul className={s.checks}>
        {CHECKS.map((c) => {
          const on = done.includes(c.id);
          return (
            <li key={c.id} className={s.check} data-done={on ? '' : undefined}>
              <button type="button" role="checkbox" aria-checked={on} className={s.checkHit} onClick={() => { haptic(); onToggle(c.id); }}>
                <span className={s.box}>{on && <Icon name="check" size={16} />}</span>
                <span className={s.checkMain}>
                  <span className={s.checkTitle}>{c.title}</span>
                  <span className={s.checkLine}>
                    {c.id === 'prices' && price ? `Yours so far: ${money(price)} ${aVisit(visit)}. ` : ''}{c.line}
                  </span>
                </span>
              </button>
              {c.links && (
                <span className={s.checkLinks}>
                  {c.links.map((l) => ('href' in l ? (
                    <Link key={l.label} href={l.href} className={s.link} onClick={() => haptic()}>{l.label}</Link>
                  ) : (
                    <button key={l.label} type="button" className={s.link} onClick={onPrice}>{l.label}</button>
                  )))}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
