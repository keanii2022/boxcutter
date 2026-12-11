'use client';

// Quote maker: free for every signed-in owner. One question per screen (who it's for, the lines, the fine print),
// then the finished quote to copy, text, email or print. Saved quotes live in state.freeTools.quotes; the one being
// worked on lives in state.freeTools.quoteDraft and the screen lives in ?step=, so a reload or a back swipe keeps both.
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@/components/portal/Icon';
import { Button, Chip, haptic, Row, Switch, useToast } from '@/components/portal/ui';
import { kindOf, type Kind } from '@/lib/portal/kinds';
import { newId, nowIso, usePortal } from '@/lib/portal/store';
import {
  amountProblem, blankItem, blankQuote, depositNeedsStateNote, docTitle, emailSubject, extrasProblem, filledItems,
  formatDate, formatMoney, hintsFor, LIMITS, lineProblem, LONG_TEXT, nextNumber, pastGoodUntil, quoteProblem, quoteText,
  rememberItems, replyYesOn, sameContent, savedItemLabel, totalsOf, unitOf,
  type AmountKind, type AmountMode, type DocType, type LineUnit, type Quote, type QuoteDraft, type QuoteFrom,
  type QuoteHints, type QuoteItem, type QuoteStatus, type SavedItem,
} from '@/lib/portal/tools/quote';

import type { PortalState } from '@/lib/portal/types';
import { QuoteDoc } from './QuoteDoc';
import s from './Quote.module.css';
import { useDeskHref } from '@/components/portal/desk/DeskBase';
import { quoteLink } from '@/lib/portal/tools/quoteLink';

type Step = 'list' | 'customer' | 'items' | 'extras' | 'preview';
const FLOW: Step[] = ['customer', 'items', 'extras', 'preview'];
const isEditing = (step: Step) => step === 'customer' || step === 'items' || step === 'extras';

// Same fallback as the reply helper: no picked kind of work means the trade the portal guessed stands in.
const cap = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

// The print view lives outside the portal app on purpose: printing hides every other child of <body>,
// which a CSS module can't select, so these few global rules ride along with the quote screen.
const PRINT_CSS = `
@media screen { .quote-print { display: none; } }
@media print {
  @page { margin: 14mm; }
  html, body { background: #fff !important; color-scheme: light; }
  body > *:not(.quote-print) { display: none !important; }
}`;

// Each step pushes a history entry tagged with how deep into the flow it is and which step it came from,
// so the on-screen back button can step the browser back (keeping the phone's back gesture in line with it).
interface FlowEntry { quoteDepth?: number; quoteBack?: Step }
const flowEntry = (): FlowEntry => (window.history.state ?? {}) as FlowEntry;
const urlStep = (): Step => {
  const wanted = new URLSearchParams(window.location.search).get('step') as Step | null;
  return wanted && FLOW.includes(wanted) ? wanted : 'list';
};
const urlFor = (step: Step) => (step === 'list' ? window.location.pathname : `${window.location.pathname}?step=${step}`);

const EMPTY = blankQuote('', '');
const hasContent = (quote: Quote) => Boolean(quote.customer.name.trim() || filledItems(quote).length);

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

const withQuotes = (st: PortalState, change: (quotes: Quote[]) => Quote[]): PortalState => ({
  ...st, freeTools: { ...st.freeTools, quotes: change(st.freeTools?.quotes ?? []) },
});

export function QuoteMaker() {
  const deskHref = useDeskHref();
  const { state, update } = usePortal();
  const toast = useToast();
  const quotes = state.freeTools?.quotes ?? [];
  const record = state.freeTools?.quoteDraft;
  const draft = record?.quote ?? EMPTY;
  const savedVersion = quotes.find((q) => q.id === draft.id);
  const isSaved = Boolean(savedVersion);
  const dirty = Boolean(savedVersion && !sameContent(savedVersion, draft));

  // A step needs a draft to show, and the finished quote needs it saved.
  const reachable = (wanted: Step): Step => {
    if (wanted === 'list' || !record) return 'list';
    if (wanted === 'preview' && !isSaved) return 'extras';
    return wanted;
  };
  const [step, setStep] = useState<Step>(() => reachable(urlStep()));
  const [leaving, setLeaving] = useState<Step | null>(null);
  const [fromName, setFromName] = useState('');
  const here = useRef<{ state: unknown; url: string } | null>(null);
  const discarding = useRef(false);
  const saving = useRef(false);

  // On the sample desk the free tool still speaks as them, not as the made-up owner.
  const me = state.planRequest?.user ?? state.user;
  const kind = kindOf(me);
  const hints = hintsFor(kind);
  const from: QuoteFrom = { business: me?.business?.trim() ?? '', owner: me?.firstName?.trim() ?? '', email: me?.email?.trim() ?? '' };
  const askFrom = !from.business && !from.owner;

  const needsConfirm = (to: Step) => isEditing(step) && (to === 'list' || to === 'preview') && dirty;

  useEffect(() => {
    const entry = flowEntry();
    if (entry.quoteDepth === undefined) {
      // First visit to this page in the tab: make the entry under it the list, so back always lands somewhere sane.
      window.history.replaceState({ quoteDepth: 0 }, '', urlFor('list'));
      if (step !== 'list') window.history.pushState({ quoteDepth: 1, quoteBack: 'list' }, '', urlFor(step));
    } else if (urlStep() !== step) {
      window.history.replaceState(entry, '', urlFor(step));
    }
    here.current = { state: window.history.state, url: window.location.href };
  }, [step]);

  useEffect(() => {
    const onPop = () => {
      const to = reachable(urlStep());
      if (!discarding.current && needsConfirm(to) && here.current) {
        window.history.pushState(here.current.state, '', here.current.url);
        haptic(20);
        setLeaving(to);
        return;
      }
      discarding.current = false;
      setLeaving(null);
      setStep(to);
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  });

  const writeDraft = (quote: Quote, copyOf = record?.copyOf ?? '') =>
    update((st) => ({ ...st, freeTools: { ...st.freeTools, quoteDraft: { quote, copyOf } } }));

  const go = (next: Step) => {
    haptic();
    setLeaving(null);
    const current = urlStep();
    if (next !== current) {
      window.history.pushState({ quoteDepth: (flowEntry().quoteDepth ?? 0) + 1, quoteBack: current }, '', urlFor(next));
    }
    setStep(next);
    window.scrollTo({ top: 0 });
  };

  /** Steps backward through the browser's own history when it can, so forward entries don't pile up. */
  const leaveTo = (target: Step) => {
    haptic();
    setLeaving(null);
    const { quoteDepth = 0, quoteBack } = flowEntry();
    if (target === 'list' && quoteDepth > 0) window.history.go(-quoteDepth);
    else if (quoteBack === target) window.history.back();
    else {
      discarding.current = false;
      window.history.replaceState({ quoteDepth: Math.max(quoteDepth - 1, 0) }, '', urlFor(target));
      setStep(target);
      window.scrollTo({ top: 0 });
    }
  };

  const back = (target: Step) => {
    if (needsConfirm(target)) {
      haptic(20);
      setLeaving(target);
      return;
    }
    leaveTo(target);
  };

  const discard = () => {
    if (!leaving) return;
    if (savedVersion) writeDraft(savedVersion);
    discarding.current = true;
    leaveTo(leaving);
  };

  const startNew = () => {
    const before = record;
    writeDraft(blankQuote(newId(), newId()), '');
    go('customer');
    if (before && hasContent(before.quote) && !quotes.some((q) => q.id === before.quote.id)) {
      toast('Old draft cleared', {
        label: 'Undo',
        run: () => update((st) => ({ ...st, freeTools: { ...st.freeTools, quoteDraft: before } })),
      });
    }
  };

  const resume = () => go('customer');

  const open = (quote: Quote) => {
    writeDraft(quote, '');
    go('preview');
  };

  const saveFrom = (business: string) => update((st) => {
    if (st.planRequest?.user) return { ...st, planRequest: { ...st.planRequest, user: { ...st.planRequest.user, business } } };
    if (st.user) return { ...st, user: { ...st.user, business } };
    return st;
  });

  const save = () => {
    const problem = quoteProblem(draft, kind.visit) ?? extrasProblem(draft);
    if (problem) {
      haptic(20);
      toast(problem);
      return;
    }
    // Two taps in the same instant would both see an unsaved quote; the second one is dropped.
    if (saving.current) return;
    saving.current = true;
    window.setTimeout(() => { saving.current = false; }, 600);

    const before = savedVersion;
    const unchanged = Boolean(before && sameContent(before, draft));
    const now = nowIso();
    const fresh = before ? null : nextNumber(quotes, state.freeTools?.quoteCounter);
    const saved: Quote = {
      ...draft,
      number: before?.number ?? fresh?.number ?? draft.number,
      createdAt: before?.createdAt ?? now,
      updatedAt: before && unchanged ? before.updatedAt : now,
      customer: { name: draft.customer.name.trim(), phone: draft.customer.phone.trim(), email: draft.customer.email.trim() },
      items: filledItems(draft),
    };
    update((st) => {
      const list = st.freeTools?.quotes ?? [];
      const exists = list.some((q) => q.id === saved.id);
      const counter = st.freeTools?.quoteCounter ?? 0;
      return {
        ...st,
        freeTools: {
          ...st.freeTools,
          quotes: exists ? list.map((q) => (q.id === saved.id ? saved : q)) : [saved, ...list],
          quoteCounter: fresh ? Math.max(counter, fresh.count) : st.freeTools?.quoteCounter,
          quoteItems: rememberItems(st.freeTools?.quoteItems ?? [], saved.items),
          quoteDraft: { quote: saved, copyOf: '' },
        },
      };
    });
    go('preview');
    toast(!before ? `Saved as ${saved.number}` : unchanged ? `No changes to ${saved.number}` : `${saved.number} updated`);
  };

  const duplicate = () => {
    writeDraft({
      ...draft,
      id: newId(),
      number: '',
      status: undefined,
      items: draft.items.map((item) => ({ ...item, id: newId() })),
    }, draft.number);
    go('customer');
    toast('Copy made. Change what’s different.');
  };

  const remove = () => {
    const gone = draft;
    const index = quotes.findIndex((q) => q.id === gone.id);
    update((st) => {
      const after = withQuotes(st, (list) => list.filter((q) => q.id !== gone.id));
      return { ...after, freeTools: { ...after.freeTools, quoteDraft: undefined } };
    });
    leaveTo('list');
    toast(`Deleted ${gone.number}`, {
      label: 'Undo',
      run: () => update((st) => withQuotes(st, (list) => {
        if (list.some((q) => q.id === gone.id)) return list;
        const next = [...list];
        next.splice(Math.min(Math.max(index, 0), next.length), 0, gone);
        return next;
      })),
    });
  };

  const setStatus = (status: QuoteStatus | undefined) => update((st) => ({
    ...st,
    freeTools: {
      ...st.freeTools,
      quotes: (st.freeTools?.quotes ?? []).map((q) => (q.id === draft.id ? { ...q, status } : q)),
      quoteDraft: { quote: { ...draft, status }, copyOf: '' },
    },
  }));

  const next = (problem: string | null, to: Step | (() => void)) => {
    if (problem) {
      haptic(20);
      toast(problem);
      return;
    }
    if (typeof to === 'function') to();
    else go(to);
  };

  const backTo: Record<Exclude<Step, 'list'>, { step: Step; label: string }> = {
    customer: isSaved ? { step: 'preview', label: draft.number } : { step: 'list', label: 'Quotes' },
    items: { step: 'customer', label: cap(kind.person) },
    extras: { step: 'items', label: `${cap(kind.visit)} details` },
    preview: { step: 'list', label: 'Quotes' },
  };

  const customerDone = () => {
    const problem = !draft.customer.name.trim() ? 'Add who it’s for first.'
      : askFrom && !fromName.trim() ? 'Add who the quote is from.' : null;
    next(problem, () => {
      if (askFrom) saveFrom(fromName.trim());
      go('items');
    });
  };

  return (
    <main className={`p-screen ${s.screen}`}>
      {step === 'list' ? (
        <Link href={deskHref()} className="p-back" onClick={() => haptic()}>
          <Icon name="arrowLeft" size={18} />Desk
        </Link>
      ) : (
        <button type="button" className="p-back" onClick={() => back(backTo[step].step)}>
          <Icon name="arrowLeft" size={18} />{backTo[step].label}
        </button>
      )}

      {leaving && (
        <div className={s.confirm} role="alert">
          <p>Throw away your changes to {draft.number}?</p>
          <div className={s.confirmRow}>
            <Button variant="secondary" small onClick={() => setLeaving(null)}>Keep editing</Button>
            <Button variant="ghost" small icon="trash" onClick={discard}>Discard changes</Button>
          </div>
        </div>
      )}

      {step === 'list' && (
        <QuoteList quotes={quotes} draft={record && !isSaved && hasContent(draft) ? record : null} onNew={startNew} onResume={resume} onOpen={open} />
      )}

      {step === 'customer' && (
        <CustomerStep
          quote={draft}
          kind={kind}
          eyebrow={draft.number ? `Editing ${draft.number}` : record?.copyOf ? `Copy of ${record.copyOf}` : 'New quote'}
          askFrom={askFrom}
          fromName={fromName}
          onFromName={setFromName}
          onChange={writeDraft}
          onDone={customerDone}
        />
      )}

      {step === 'items' && (
        <ItemsStep
          quote={draft}
          kind={kind}
          hints={hints}
          savedItems={state.freeTools?.quoteItems ?? []}
          onChange={writeDraft}
          onDone={() => next(quoteProblem(draft, kind.visit), 'extras')}
        />
      )}

      {step === 'extras' && <ExtrasStep quote={draft} hints={hints} onChange={writeDraft} onDone={save} />}

      {step === 'preview' && (
        <>
          <PreviewStep
            quote={draft}
            from={from}
            column={hints.column}
            onCopied={(ok) => toast(ok ? 'Copied' : 'Couldn’t copy. Try Text it or Email it instead.')}
            ownerPhone={state.freeTools?.quotePhone ?? ''}
            onOwnerPhone={(quotePhone) => update((st) => ({ ...st, freeTools: { ...st.freeTools, quotePhone } }))}
            onLinkCopied={(ok) => toast(ok ? 'Link copied' : 'Couldn’t copy the link. Try Text link instead.')}
            onStatus={setStatus}
            onEdit={() => go('customer')}
            onDuplicate={duplicate}
            onDelete={remove}
          />
          {createPortal(
            <div className="quote-print"><QuoteDoc quote={draft} from={from} column={hints.column} /></div>,
            document.body,
          )}
          <style>{PRINT_CSS}</style>
        </>
      )}
    </main>
  );
}

const STATUS_LABEL: Record<QuoteStatus, string> = { sent: 'Sent', accepted: 'Accepted', lost: 'Lost' };
const STATUSES = (Object.keys(STATUS_LABEL) as QuoteStatus[]).map((id) => ({ id, label: STATUS_LABEL[id] }));
const showsPast = (q: Quote) => q.status !== 'accepted' && q.status !== 'lost' && pastGoodUntil(q);

function QuoteList({ quotes, draft, onNew, onResume, onOpen }: {
  quotes: Quote[]; draft: QuoteDraft | null; onNew: () => void; onResume: () => void; onOpen: (q: Quote) => void;
}) {
  const newestFirst = [...quotes].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <>
      <header className="p-page-header">
        <span className="p-eyebrow">Quote maker · Free</span>
        <h1 className="p-title">Quotes</h1>
        <p className="p-body-2">A clean quote in about a minute, ready to text, email or print.</p>
      </header>
      <Button block icon="plus" onClick={onNew}>New quote</Button>
      {draft && (
        <div className={`p-list ${s.resume}`}>
          <Row
            icon="edit"
            title="Pick up where you left off"
            sub={draft.quote.customer.name.trim() || 'No name yet'}
            chevron
            onClick={onResume}
          />
        </div>
      )}
      {newestFirst.length === 0 ? (
        <div className={`p-empty ${s.empty}`}>
          <span className={s.emptyIcon}><Icon name="receipt" size={24} /></span>
          <p>No quotes yet. Your saved ones show up here.</p>
        </div>
      ) : (
        <section className="p-section">
          <div className="p-section-head"><h2 className="p-section-title">Saved</h2></div>
          <div className="p-list">
            {newestFirst.map((q) => (
              <Row
                key={q.id}
                title={<span className={s.rowTitle}>{q.customer.name}</span>}
                sub={(
                  <>
                    {q.number} · {formatDate(q.updatedAt)}{q.status && ` · ${STATUS_LABEL[q.status]}`}
                    {showsPast(q) && <span className={`p-badge p-badge--quiet ${s.rowBadge}`}>Past good-until</span>}
                  </>
                )}
                end={<span className={s.rowTotal}>{formatMoney(totalsOf(q).total)}</span>}
                chevron
                onClick={() => onOpen(q)}
              />
            ))}
          </div>
        </section>
      )}
    </>
  );
}

/** Shows how close they are to a text limit once they're near it, instead of cutting them off without a word. */
function Counter({ length, max }: { length: number; max: number }) {
  if (length < max * 0.85) return null;
  return <span className={s.counter} aria-live="polite">{length}/{max}</span>;
}

function TextField({ label, value, onChange, placeholder, max, type = 'text', inputMode, autoCapitalize = 'off', optional, counter }: {
  label: string; value: string; onChange: (v: string) => void; placeholder: string; max: number;
  type?: string; inputMode?: 'tel' | 'email' | 'text'; autoCapitalize?: string; optional?: boolean; counter?: boolean;
}) {
  return (
    <label className={s.field}>
      <span className={s.fieldLabel}>{label}{optional && <span className={s.optional}> · optional</span>}</span>
      <input
        className="p-field"
        type={type}
        value={value}
        placeholder={placeholder}
        maxLength={max}
        inputMode={inputMode}
        autoCapitalize={autoCapitalize}
        autoComplete="off"
        onChange={(e) => onChange(e.target.value)}
      />
      {counter && <Counter length={value.length} max={max} />}
    </label>
  );
}

function AmountField({ label, value, onChange, kind, placeholder, unit, optional }: {
  label: string; value: string; onChange: (v: string) => void; kind: AmountKind; placeholder: string;
  unit?: '$' | '%'; optional?: boolean;
}) {
  const problem = amountProblem(value, kind);
  return (
    <label className={s.field}>
      <span className={s.fieldLabel}>{label}{optional && <span className={s.optional}> · optional</span>}</span>
      <span className={unit === '$' ? s.dollar : unit === '%' ? s.percent : s.plain}>
        <input
          className="p-field"
          value={value}
          placeholder={placeholder}
          maxLength={LIMITS.amount}
          inputMode="decimal"
          autoComplete="off"
          aria-invalid={problem ? true : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
      </span>
      {problem && <span className={s.problem} role="alert">{problem}</span>}
    </label>
  );
}

function CustomerStep({ quote, kind, eyebrow, askFrom, fromName, onFromName, onChange, onDone }: {
  quote: Quote; kind: Kind; eyebrow: string; askFrom: boolean; fromName: string; onFromName: (v: string) => void;
  onChange: (q: Quote) => void; onDone: () => void;
}) {
  const set = (field: keyof Quote['customer'], value: string) => onChange({ ...quote, customer: { ...quote.customer, [field]: value } });
  return (
    <>
      <header className="p-page-header">
        <span className="p-eyebrow">{eyebrow}</span>
        <h1 className="p-title">Who’s it for?</h1>
        <p className="p-body-2">Just a name is fine. Phone or email fills in the send buttons.</p>
      </header>
      <form className={s.fields} onSubmit={(e) => { e.preventDefault(); onDone(); }}>
        {askFrom && (
          <div className={s.askFrom}>
            <TextField
              label="What should the quote say it’s from?"
              value={fromName}
              onChange={onFromName}
              placeholder="Rivera Home Repair"
              max={LIMITS.business}
              autoCapitalize="words"
            />
            <span className={s.hint}>Your business or your name. Asked once, saved to your account.</span>
          </div>
        )}
        <TextField
          label={`${cap(kind.person)} name`}
          value={quote.customer.name}
          onChange={(v) => set('name', v)}
          placeholder="Sam Rivera"
          max={LIMITS.name}
          autoCapitalize="words"
        />
        <TextField label="Phone" value={quote.customer.phone} onChange={(v) => set('phone', v)} placeholder="(555) 010-0000" max={LIMITS.phone} type="tel" inputMode="tel" optional />
        <TextField label="Email" value={quote.customer.email} onChange={(v) => set('email', v)} placeholder="sam@example.com" max={LIMITS.email} type="email" inputMode="email" optional />
        <Button type="submit" block icon="arrowRight">Next</Button>
      </form>
    </>
  );
}

const UNITS: { id: LineUnit; label: string }[] = [
  { id: 'flat', label: 'Flat' },
  { id: 'each', label: 'Each' },
  { id: 'hour', label: 'Hourly' },
];

function ItemsStep({ quote, kind, hints, savedItems, onChange, onDone }: {
  quote: Quote; kind: Kind; hints: QuoteHints; savedItems: SavedItem[]; onChange: (q: Quote) => void; onDone: () => void;
}) {
  const setItem = (id: string, change: Partial<QuoteItem>) =>
    onChange({ ...quote, items: quote.items.map((item) => (item.id === id ? { ...item, ...change } : item)) });
  const removeItem = (id: string) => {
    haptic();
    onChange({ ...quote, items: quote.items.filter((item) => item.id !== id) });
  };
  const addItem = () => onChange({ ...quote, items: [...quote.items, blankItem(newId())] });
  const addSaved = (saved: SavedItem) => {
    const line: QuoteItem = { id: newId(), description: saved.description, qty: '1', price: saved.price, unit: saved.unit, keep: true };
    const [only] = quote.items;
    const blank = quote.items.length === 1 && !only.description.trim() && !only.price.trim();
    onChange({ ...quote, items: blank ? [line] : [...quote.items, line] });
  };
  const inQuote = new Set(quote.items.map((item) => item.description.trim().toLowerCase()));
  const chips = savedItems.filter((item) => !inQuote.has(item.description.toLowerCase()));
  const { subtotal } = totalsOf(quote);

  return (
    <>
      <header className="p-page-header">
        <span className="p-eyebrow">For {quote.customer.name.trim()}</span>
        <h1 className="p-title">{cap(kind.visit)} details</h1>
        <p className="p-body-2">One line for each thing you charge for.</p>
      </header>
      <form className={s.fields} onSubmit={(e) => { e.preventDefault(); onDone(); }}>
        {chips.length > 0 && (
          <div className={s.field}>
            <span className={s.fieldLabel}>Your items</span>
            <span className={s.chips}>
              {chips.map((item) => <Chip key={item.description} onClick={() => addSaved(item)}>{savedItemLabel(item)}</Chip>)}
            </span>
          </div>
        )}
        {quote.items.map((item, i) => {
          const unit = unitOf(item);
          const tooBig = lineProblem(item);
          return (
            <div key={item.id} className={s.item} role="group" aria-label={`Line ${i + 1}`}>
              <div className={s.itemHead}>
                <span>Line {i + 1}</span>
                {quote.items.length > 1 && (
                  <button type="button" className={s.itemRemove} onClick={() => removeItem(item.id)} aria-label={`Remove line ${i + 1}`}>
                    <Icon name="trash" size={16} />
                  </button>
                )}
              </div>
              <TextField
                label="What it’s for"
                value={item.description}
                onChange={(v) => setItem(item.id, { description: v })}
                placeholder={i === 0 ? hints.first : hints.second}
                max={LIMITS.description}
                autoCapitalize="sentences"
                counter
              />
              <Segmented label="Priced" options={UNITS} value={unit} onChange={(v) => setItem(item.id, { unit: v })} />
              {unit === 'flat' ? (
                <AmountField label="Price" value={item.price} onChange={(v) => setItem(item.id, { price: v })} kind="price" placeholder="0.00" unit="$" />
              ) : (
                <div className={s.itemNumbers}>
                  <AmountField label={unit === 'hour' ? 'Hours' : 'Qty'} value={item.qty} onChange={(v) => setItem(item.id, { qty: v })} kind="qty" placeholder="1" />
                  <AmountField label={unit === 'hour' ? 'Per hour' : 'Price each'} value={item.price} onChange={(v) => setItem(item.id, { price: v })} kind="price" placeholder="0.00" unit="$" />
                </div>
              )}
              {tooBig && <span className={s.problem} role="alert">{tooBig}</span>}
              <div className={s.toggleRow}>
                <span>Save as an item</span>
                <Switch on={Boolean(item.keep)} onChange={(on) => setItem(item.id, { keep: on })} label={`Save line ${i + 1} as an item`} />
              </div>
            </div>
          );
        })}
        <button type="button" className={s.addLine} onClick={() => { haptic(); addItem(); }}>
          <Icon name="plus" size={17} />Add a line
        </button>
        <p className={s.running}><span>Subtotal</span><strong>{formatMoney(subtotal)}</strong></p>
        <Button type="submit" block icon="arrowRight">Next</Button>
      </form>
    </>
  );
}

function Segmented<T extends string>({ label, options, value, onChange }: {
  label: string; options: { id: T; label: string }[]; value: T | undefined; onChange: (v: T) => void;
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

const AMOUNT_MODES: { id: AmountMode; label: string }[] = [
  { id: 'percent', label: 'Percent' },
  { id: 'flat', label: 'Flat $' },
];
const DOC_TYPES: { id: DocType; label: string }[] = [
  { id: 'quote', label: 'Quote' },
  { id: 'estimate', label: 'Estimate' },
];
const VALID_CHOICES = ['14', '30', '60'];

function ExtrasStep({ quote, hints, onChange, onDone }: { quote: Quote; hints: QuoteHints; onChange: (q: Quote) => void; onDone: () => void }) {
  const t = totalsOf(quote);
  const percent = quote.deposit.mode === 'percent';
  const discount = quote.discount ?? { mode: 'percent' as const, value: '' };
  const offPercent = discount.mode === 'percent';
  return (
    <>
      <header className="p-page-header">
        <h1 className="p-title">The fine print</h1>
        <p className="p-body-2">All optional. Skip what you don’t use.</p>
      </header>
      <form className={s.fields} onSubmit={(e) => { e.preventDefault(); onDone(); }}>
        <div className={s.field}>
          <span className={s.fieldLabel}>Send it as</span>
          <Segmented label="Send it as" options={DOC_TYPES} value={quote.docType ?? 'quote'} onChange={(docType) => onChange({ ...quote, docType })} />
          {quote.docType === 'estimate' && <span className={s.hint}>Adds “Final price may change if the job changes.”</span>}
        </div>

        <div className={s.field}>
          <span className={s.fieldLabel}>Discount</span>
          <Segmented
            label="Discount as"
            options={AMOUNT_MODES}
            value={discount.mode}
            onChange={(mode) => onChange({ ...quote, discount: { mode, value: '' } })}
          />
          <AmountField
            label={offPercent ? 'Percent off' : 'Amount off'}
            value={discount.value}
            onChange={(v) => onChange({ ...quote, discount: { ...discount, value: v } })}
            kind={discount.mode}
            placeholder={offPercent ? '10' : '25'}
            unit={offPercent ? '%' : '$'}
          />
          {t.discountOver && !amountProblem(discount.value, discount.mode) && (
            <span className={s.problem} role="alert">More than the {formatMoney(t.subtotal)} subtotal</span>
          )}
        </div>

        <AmountField label="Tax" value={quote.taxPct} onChange={(v) => onChange({ ...quote, taxPct: v })} kind="percent" placeholder="0" unit="%" />

        <div className={s.field}>
          <span className={s.fieldLabel}>Deposit</span>
          <Segmented
            label="Deposit as"
            options={AMOUNT_MODES}
            value={quote.deposit.mode}
            onChange={(mode) => onChange({ ...quote, deposit: { mode, value: '' } })}
          />
          <AmountField
            label={percent ? 'Percent of the total' : 'Amount'}
            value={quote.deposit.value}
            onChange={(v) => onChange({ ...quote, deposit: { ...quote.deposit, value: v } })}
            kind={quote.deposit.mode}
            placeholder={percent ? '10' : '100'}
            unit={percent ? '%' : '$'}
          />
          {t.depositOver && !amountProblem(quote.deposit.value, quote.deposit.mode) ? (
            <span className={s.problem} role="alert">More than the {formatMoney(t.total)} total</span>
          ) : t.deposit > 0 && (
            <span className={s.hint}>{formatMoney(t.deposit)} of {formatMoney(t.total)} up front</span>
          )}
          {depositNeedsStateNote(t) && !t.depositOver && (
            <span className={s.hint}>
              Some states cap deposits on home repair work (California: 10% or $1,000, whichever is less). Check your state’s rule.
            </span>
          )}
        </div>

        <div className={s.field}>
          <AmountField label="Good for (days)" value={quote.validDays} onChange={(v) => onChange({ ...quote, validDays: v })} kind="days" placeholder="30" />
          <span className={s.chips}>
            {VALID_CHOICES.map((d) => (
              <Chip key={d} picked={quote.validDays.trim() === d} onClick={() => onChange({ ...quote, validDays: d })}>{d} days</Chip>
            ))}
          </span>
        </div>

        <label className={s.field}>
          <span className={s.fieldLabel}>Notes or terms</span>
          <textarea
            className={`p-field ${s.notes}`}
            value={quote.notes}
            maxLength={LIMITS.notes}
            placeholder={hints.notes}
            rows={3}
            onChange={(e) => onChange({ ...quote, notes: e.target.value })}
          />
          <Counter length={quote.notes.length} max={LIMITS.notes} />
        </label>

        <div className={s.toggleRow}>
          <span>Add “reply YES to book”</span>
          <Switch on={replyYesOn(quote)} onChange={(replyYes) => onChange({ ...quote, replyYes })} label="Add reply YES to book" />
        </div>

        <Button type="submit" block icon="receipt">See the {docTitle(quote).toLowerCase()}</Button>
      </form>
    </>
  );
}

function PreviewStep({ quote, from, column, ownerPhone, onOwnerPhone, onLinkCopied, onCopied, onStatus, onEdit, onDuplicate, onDelete }: {
  quote: Quote; from: QuoteFrom; column: string;
  ownerPhone: string; onOwnerPhone: (phone: string) => void; onLinkCopied: (ok: boolean) => void;
  onCopied: (ok: boolean) => void; onStatus: (status: QuoteStatus | undefined) => void;
  onEdit: () => void; onDuplicate: () => void; onDelete: () => void;
}) {
  const text = quoteText(quote, from);
  const long = text.length > LONG_TEXT;
  const phone = quote.customer.phone.replace(/[^\d+]/g, '');
  const sms = `sms:${phone}?&body=${encodeURIComponent(text)}`;
  const mail = `mailto:${encodeURIComponent(quote.customer.email)}?subject=${encodeURIComponent(emailSubject(quote, from))}&body=${encodeURIComponent(text)}`;
  const [link, setLink] = useState('');

  useEffect(() => {
    let live = true;
    quoteLink(window.location.origin, { quote, from, column, phone: ownerPhone }).then((made) => live && setLink(made), () => live && setLink(''));
    return () => { live = false; };
  }, [quote, from, column, ownerPhone]);

  const greeting = quote.customer.name.trim() ? `Hi ${quote.customer.name.trim().split(/\s+/)[0]}! ` : 'Hi! ';
  const linkText = `${greeting}Here’s your ${docTitle(quote).toLowerCase()} ${quote.number}${from.business ? ` from ${from.business}` : ''}: ${link}`;
  const linkSms = `sms:${phone}?&body=${encodeURIComponent(linkText)}`;

  return (
    <>
      <header className="p-page-header">
        <span className="p-eyebrow">{quote.number} · {quote.customer.name}</span>
        <h1 className="p-title-m">Here’s your {docTitle(quote).toLowerCase()}</h1>
      </header>

      <QuoteDoc quote={quote} from={from} column={column} />

      <div className={s.actions}>
        <Button block icon="copy" onClick={async () => onCopied(await copyText(text))}>Copy</Button>
        <div className={s.sendRow}>
          <a className="p-btn p-btn--secondary" href={sms} onClick={() => haptic()}><Icon name="message" size={19} />{long ? 'Text (long)' : 'Text it'}</a>
          <a className="p-btn p-btn--secondary" href={mail} onClick={() => haptic()}><Icon name="mail" size={19} />Email it</a>
        </div>
        {long && <p className={s.hint}>That’s a long text. Email it or send the PDF so nothing gets cut off.</p>}
        <Button variant="secondary" block icon="receipt" onClick={() => window.print()}>Print or save as PDF</Button>
      </div>

      <section className={s.linkCard} aria-label="Send a link">
        <span className={s.linkEyebrow}>New · Send a link</span>
        <p className={s.linkLede}>They open it on their phone and tap <strong>Yes, book it</strong>. Nothing to download, no account.</p>
        <TextField label="Your number, for their Yes button" value={ownerPhone} onChange={onOwnerPhone} placeholder="(555) 010-0000" max={LIMITS.phone} type="tel" inputMode="tel" optional />
        <div className={s.sendRow}>
          <a className="p-btn p-btn--secondary" href={link ? linkSms : undefined} aria-disabled={!link} onClick={() => haptic()}><Icon name="message" size={19} />Text link</a>
          <Button variant="secondary" icon="copy" disabled={!link} onClick={async () => onLinkCopied(await copyText(link))}>Copy link</Button>
        </div>
        {link && <a className={s.linkPeek} href={link} target="_blank" rel="noopener noreferrer">See what they’ll see</a>}
      </section>

      <div className={`${s.field} ${s.status}`}>
        <span className={s.fieldLabel}>
          Where it stands
          {showsPast(quote) && <span className={`p-badge p-badge--quiet ${s.rowBadge}`}>Past good-until</span>}
        </span>
        <Segmented label="Where it stands" options={STATUSES} value={quote.status} onChange={(v) => onStatus(v === quote.status ? undefined : v)} />
      </div>

      <p className={s.jackLine}>Jack follows up on quotes so they don’t go quiet.</p>

      <div className={s.outs}>
        <Button variant="secondary" small icon="edit" onClick={onEdit}>Edit</Button>
        <Button variant="secondary" small icon="copy" onClick={onDuplicate}>Duplicate</Button>
        <Button variant="ghost" small icon="trash" onClick={onDelete}>Delete</Button>
      </div>
    </>
  );
}
