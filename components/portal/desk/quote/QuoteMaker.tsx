'use client';

// Quote maker: free for every signed-in owner. One question per screen (who it's for, the lines, the fine print),
// then the finished quote to copy, text, email or print. Saved quotes live in state.freeTools.quotes.
import Link from 'next/link';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@/components/portal/Icon';
import { Button, Chip, haptic, Row, useToast } from '@/components/portal/ui';
import { customKind, kindByLabel, type Kind } from '@/lib/portal/kinds';
import { newId, nowIso, usePortal } from '@/lib/portal/store';
import {
  amountProblem, blankItem, blankQuote, emailSubject, extrasProblem, filledItems, formatDate, formatMoney, LIMITS,
  nextNumber, quoteProblem, quoteText, totalsOf,
  type AmountKind, type DepositMode, type Quote, type QuoteFrom, type QuoteItem,
} from '@/lib/portal/tools/quote';
import { tradeOf } from '@/lib/portal/trades';
import type { PortalState, PortalUser, Trade } from '@/lib/portal/types';
import { QuoteDoc } from './QuoteDoc';
import s from './Quote.module.css';

type Step = 'list' | 'customer' | 'items' | 'extras' | 'preview';

// Same fallback as the reply helper: no picked kind of work means the trade the portal guessed stands in.
const TRADE_KIND: Record<Trade, string> = { groomer: 'Pet grooming', cleaner: 'House cleaning', landscaper: 'Landscaping', handyman: 'Handyman' };

function kindOf(user: PortalUser | null): Kind {
  if (user?.kind) return kindByLabel(user.kind) ?? customKind(user.kind);
  return kindByLabel(TRADE_KIND[tradeOf(user)]) ?? customKind('General');
}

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
  const { state, update } = usePortal();
  const toast = useToast();
  const [step, setStep] = useState<Step>('list');
  const [draft, setDraft] = useState<Quote>(() => blankQuote('', ''));
  const [copyOf, setCopyOf] = useState('');

  const quotes = state.freeTools?.quotes ?? [];
  // On the sample desk the free tool still speaks as them, not as the made-up owner.
  const me = state.planRequest?.user ?? state.user;
  const kind = kindOf(me);
  const from: QuoteFrom = { business: me?.business?.trim() ?? '', owner: me?.firstName?.trim() ?? '', email: me?.email?.trim() ?? '' };
  const isSaved = quotes.some((q) => q.id === draft.id);

  const go = (next: Step) => {
    haptic();
    setStep(next);
    window.scrollTo({ top: 0 });
  };

  const startNew = () => {
    setDraft(blankQuote(newId(), newId()));
    setCopyOf('');
    go('customer');
  };

  const open = (quote: Quote) => {
    setDraft(quote);
    setCopyOf('');
    go('preview');
  };

  const save = () => {
    const now = nowIso();
    const saved: Quote = {
      ...draft,
      number: isSaved ? draft.number : nextNumber(quotes),
      createdAt: isSaved ? draft.createdAt : now,
      updatedAt: now,
      customer: { name: draft.customer.name.trim(), phone: draft.customer.phone.trim(), email: draft.customer.email.trim() },
      items: filledItems(draft),
    };
    update((st) => withQuotes(st, (list) => (isSaved ? list.map((q) => (q.id === saved.id ? saved : q)) : [saved, ...list])));
    setDraft(saved);
    go('preview');
    toast(isSaved ? `${saved.number} updated` : `Saved as ${saved.number}`);
  };

  const duplicate = () => {
    setCopyOf(draft.number);
    setDraft({
      ...draft,
      id: newId(),
      number: '',
      items: draft.items.map((item) => ({ ...item, id: newId() })),
    });
    go('customer');
    toast('Copy made. Change what’s different.');
  };

  const remove = () => {
    const gone = draft;
    const index = quotes.findIndex((q) => q.id === gone.id);
    update((st) => withQuotes(st, (list) => list.filter((q) => q.id !== gone.id)));
    go('list');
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
    customer: { step: 'list', label: 'Quotes' },
    items: { step: 'customer', label: cap(kind.person) },
    extras: { step: 'items', label: `${cap(kind.visit)} details` },
    preview: { step: 'list', label: 'Quotes' },
  };

  return (
    <main className={`p-screen ${s.screen}`}>
      {step === 'list' ? (
        <Link href="/portal/desk" className="p-back" onClick={() => haptic()}>
          <Icon name="arrowLeft" size={18} />Desk
        </Link>
      ) : (
        <button type="button" className="p-back" onClick={() => go(backTo[step].step)}>
          <Icon name="arrowLeft" size={18} />{backTo[step].label}
        </button>
      )}

      {step === 'list' && <QuoteList quotes={quotes} onNew={startNew} onOpen={open} />}

      {step === 'customer' && (
        <CustomerStep
          quote={draft}
          kind={kind}
          eyebrow={draft.number ? `Editing ${draft.number}` : copyOf ? `Copy of ${copyOf}` : 'New quote'}
          onChange={setDraft}
          onDone={() => next(draft.customer.name.trim() ? null : 'Add who it’s for first.', 'items')}
        />
      )}

      {step === 'items' && (
        <ItemsStep quote={draft} kind={kind} onChange={setDraft} onDone={() => next(quoteProblem(draft, kind.visit), 'extras')} />
      )}

      {step === 'extras' && <ExtrasStep quote={draft} onChange={setDraft} onDone={() => next(extrasProblem(draft), save)} />}

      {step === 'preview' && (
        <>
          <PreviewStep
            quote={draft}
            from={from}
            visit={cap(kind.visit)}
            onCopied={(ok) => toast(ok ? 'Copied' : 'Couldn’t copy. Try Text it or Email it instead.')}
            onEdit={() => go('customer')}
            onDuplicate={duplicate}
            onDelete={remove}
          />
          {createPortal(
            <div className="quote-print"><QuoteDoc quote={draft} from={from} visit={cap(kind.visit)} /></div>,
            document.body,
          )}
          <style>{PRINT_CSS}</style>
        </>
      )}
    </main>
  );
}

function QuoteList({ quotes, onNew, onOpen }: { quotes: Quote[]; onNew: () => void; onOpen: (q: Quote) => void }) {
  const newestFirst = [...quotes].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <>
      <header className="p-page-header">
        <span className="p-eyebrow">Quote maker · Free</span>
        <h1 className="p-title">Quotes</h1>
        <p className="p-body-2">A clean quote in about a minute, ready to text, email or print.</p>
      </header>
      <Button block icon="plus" onClick={onNew}>New quote</Button>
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
                sub={`${q.number} · ${formatDate(q.updatedAt)}`}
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

function TextField({ label, value, onChange, placeholder, max, type = 'text', inputMode, autoCapitalize = 'off', optional }: {
  label: string; value: string; onChange: (v: string) => void; placeholder: string; max: number;
  type?: string; inputMode?: 'tel' | 'email' | 'text'; autoCapitalize?: string; optional?: boolean;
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

function CustomerStep({ quote, kind, eyebrow, onChange, onDone }: {
  quote: Quote; kind: Kind; eyebrow: string; onChange: (q: Quote) => void; onDone: () => void;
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

function ItemsStep({ quote, kind, onChange, onDone }: { quote: Quote; kind: Kind; onChange: (q: Quote) => void; onDone: () => void }) {
  const setItem = (id: string, change: Partial<QuoteItem>) =>
    onChange({ ...quote, items: quote.items.map((item) => (item.id === id ? { ...item, ...change } : item)) });
  const removeItem = (id: string) => {
    haptic();
    onChange({ ...quote, items: quote.items.filter((item) => item.id !== id) });
  };
  const addItem = () => onChange({ ...quote, items: [...quote.items, blankItem(newId())] });
  const { subtotal } = totalsOf(quote);

  return (
    <>
      <header className="p-page-header">
        <span className="p-eyebrow">For {quote.customer.name.trim()}</span>
        <h1 className="p-title">{cap(kind.visit)} details</h1>
        <p className="p-body-2">One line for each thing you charge for.</p>
      </header>
      <form className={s.fields} onSubmit={(e) => { e.preventDefault(); onDone(); }}>
        {quote.items.map((item, i) => (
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
              placeholder={i === 0 ? 'Deep clean, 2 bedrooms' : 'Inside the fridge'}
              max={LIMITS.description}
              autoCapitalize="sentences"
            />
            <div className={s.itemNumbers}>
              <AmountField label="Qty" value={item.qty} onChange={(v) => setItem(item.id, { qty: v })} kind="qty" placeholder="1" />
              <AmountField label="Price each" value={item.price} onChange={(v) => setItem(item.id, { price: v })} kind="price" placeholder="0.00" unit="$" />
            </div>
          </div>
        ))}
        <button type="button" className={s.addLine} onClick={() => { haptic(); addItem(); }}>
          <Icon name="plus" size={17} />Add a line
        </button>
        <p className={s.running}><span>Subtotal</span><strong>{formatMoney(subtotal)}</strong></p>
        <Button type="submit" block icon="arrowRight">Next</Button>
      </form>
    </>
  );
}

function Segmented<T extends string>({ label, options, value, onChange }: { label: string; options: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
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

const DEPOSIT_MODES: { id: DepositMode; label: string }[] = [
  { id: 'percent', label: 'Percent' },
  { id: 'flat', label: 'Flat $' },
];
const VALID_CHOICES = ['14', '30', '60'];

function ExtrasStep({ quote, onChange, onDone }: { quote: Quote; onChange: (q: Quote) => void; onDone: () => void }) {
  const t = totalsOf(quote);
  const percent = quote.deposit.mode === 'percent';
  return (
    <>
      <header className="p-page-header">
        <h1 className="p-title">The fine print</h1>
        <p className="p-body-2">All optional. Skip what you don’t use.</p>
      </header>
      <form className={s.fields} onSubmit={(e) => { e.preventDefault(); onDone(); }}>
        <AmountField label="Tax" value={quote.taxPct} onChange={(v) => onChange({ ...quote, taxPct: v })} kind="percent" placeholder="0" unit="%" />

        <div className={s.field}>
          <span className={s.fieldLabel}>Deposit</span>
          <Segmented
            label="Deposit as"
            options={DEPOSIT_MODES}
            value={quote.deposit.mode}
            onChange={(mode) => onChange({ ...quote, deposit: { mode, value: '' } })}
          />
          <AmountField
            label={percent ? 'Percent of the total' : 'Amount'}
            value={quote.deposit.value}
            onChange={(v) => onChange({ ...quote, deposit: { ...quote.deposit, value: v } })}
            kind={quote.deposit.mode}
            placeholder={percent ? '50' : '100'}
            unit={percent ? '%' : '$'}
          />
          {t.deposit > 0 && <span className={s.hint}>{formatMoney(t.deposit)} of {formatMoney(t.total)} up front</span>}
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
            placeholder="Supplies included. Half up front holds the date."
            rows={3}
            onChange={(e) => onChange({ ...quote, notes: e.target.value })}
          />
        </label>
        <Button type="submit" block icon="receipt">See the quote</Button>
      </form>
    </>
  );
}

function PreviewStep({ quote, from, visit, onCopied, onEdit, onDuplicate, onDelete }: {
  quote: Quote; from: QuoteFrom; visit: string;
  onCopied: (ok: boolean) => void; onEdit: () => void; onDuplicate: () => void; onDelete: () => void;
}) {
  const text = quoteText(quote, from);
  const phone = quote.customer.phone.replace(/[^\d+]/g, '');
  const sms = `sms:${phone}?&body=${encodeURIComponent(text)}`;
  const mail = `mailto:${encodeURIComponent(quote.customer.email)}?subject=${encodeURIComponent(emailSubject(quote, from))}&body=${encodeURIComponent(text)}`;

  return (
    <>
      <header className="p-page-header">
        <span className="p-eyebrow">{quote.number} · {quote.customer.name}</span>
        <h1 className="p-title-m">Here’s your quote</h1>
      </header>

      <QuoteDoc quote={quote} from={from} visit={visit} />

      <div className={s.actions}>
        <Button block icon="copy" onClick={async () => onCopied(await copyText(text))}>Copy</Button>
        <div className={s.sendRow}>
          <a className="p-btn p-btn--secondary" href={sms} onClick={() => haptic()}><Icon name="message" size={19} />Text it</a>
          <a className="p-btn p-btn--secondary" href={mail} onClick={() => haptic()}><Icon name="mail" size={19} />Email it</a>
        </div>
        <Button variant="secondary" block icon="receipt" onClick={() => window.print()}>Print or save as PDF</Button>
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
