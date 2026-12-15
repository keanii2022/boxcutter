'use client';

// Quote maker: free for every signed-in owner. One question per screen (who it's for, the lines, the fine print),
// then the finished quote to copy, text, email or print. Saved quotes live in state.freeTools.quotes; the one being
// worked on lives in state.freeTools.quoteDraft and the screen lives in ?step=, so a reload or a back swipe keeps both.
import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@/components/portal/Icon';
import { Button, Chip, haptic, Row, Sheet, Switch, useToast } from '@/components/portal/ui';
import { kindOf, type Kind } from '@/lib/portal/kinds';
import { getLang, tr, useLang } from '@/lib/portal/lang';
import { personWord } from '@/lib/portal/replies';
import { newId, nowIso, usePortal } from '@/lib/portal/store';
import {
  amountProblem, blankItem, blankQuote, depositNeedsStateNote, docTitle, emailSubject, estimateLine, extrasProblem, filledItems,
  formatDate, formatMoney, hintsFor, LIMITS, lineProblem, LONG_TEXT, nextNumber, pastGoodUntil, quoteLang, quoteProblem, quoteText,
  rememberItems, replyYesOn, sameContent, savedItemLabel, totalsOf, unitOf,
  type AmountKind, type AmountMode, type DocType, type LineUnit, type Quote, type QuoteDraft, type QuoteFrom,
  type QuoteHints, type QuoteItem, type QuoteLook, type QuoteStatus, type SavedItem,
} from '@/lib/portal/tools/quote';

import type { PortalState } from '@/lib/portal/types';
import { QuoteDoc } from './QuoteDoc';
import { Counter, TextField } from './QuoteFields';
import { BusinessInfo, TemplatePicker } from './QuoteLookPicker';
import s from './Quote.module.css';
import { useDeskHref, useDeskLabel, useIsPublicTools } from '@/components/portal/desk/DeskBase';
import { quoteLink } from '@/lib/portal/tools/quoteLink';
import { needsNudge, newInvoice, type DueDays, type QuoteInvoice } from '@/lib/portal/tools/quoteFollowUp';
import { copyText, InvoicePanel, InvoicePrompt, NudgePrompt } from './QuoteFollowUp';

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

const withQuotes = (st: PortalState, change: (quotes: Quote[]) => Quote[]): PortalState => ({
  ...st, freeTools: { ...st.freeTools, quotes: change(st.freeTools?.quotes ?? []) },
});

export function QuoteMaker() {
  const deskHref = useDeskHref();
  const deskLabel = useDeskLabel();
  const { state, update } = usePortal();
  const toast = useToast();
  const { tx } = useLang();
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
  // Which paper the finished screen shows; a quote that's been invoiced opens on its invoice.
  const [paper, setPaper] = useState<'quote' | 'invoice'>(() => (record?.quote.invoice ? 'invoice' : 'quote'));
  const here = useRef<{ state: unknown; url: string } | null>(null);
  const discarding = useRef(false);
  const saving = useRef(false);

  // On the sample desk the free tool still speaks as them, not as the made-up owner.
  const me = state.planRequest?.user ?? state.user;
  const kind = kindOf(me);
  const hints = hintsFor(kind);
  // The column header is on the customer's copy, so it follows the quote's language rather than the screen's.
  const column = hintsFor(kind, quoteLang(draft)).column;
  const from: QuoteFrom = { business: me?.business?.trim() ?? '', owner: me?.firstName?.trim() ?? '', email: me?.email?.trim() ?? '' };
  const askFrom = !from.business && !from.owner;
  const ownerPhone = state.freeTools?.quotePhone ?? '';
  const savedLook = state.freeTools?.quoteLook;
  const look: QuoteLook = { ...savedLook, phone: ownerPhone };

  const shownInvoice = paper === 'invoice' ? draft.invoice : undefined;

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
      toast(tx('Old draft cleared', 'Se borró el borrador anterior'), {
        label: tx('Undo', 'Deshacer'),
        run: () => update((st) => ({ ...st, freeTools: { ...st.freeTools, quoteDraft: before } })),
      });
    }
  };

  const resume = () => go('customer');

  const open = (quote: Quote) => {
    writeDraft(quote, '');
    setPaper(quote.invoice ? 'invoice' : 'quote');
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
    toast(!before
      ? tx(`Saved as ${saved.number}`, `Guardada como ${saved.number}`)
      : unchanged ? tx(`No changes to ${saved.number}`, `Sin cambios en ${saved.number}`) : tx(`${saved.number} updated`, `${saved.number} actualizada`));
  };

  const duplicate = () => {
    writeDraft({
      ...draft,
      id: newId(),
      number: '',
      status: undefined,
      sentAt: undefined,
      nudgedAt: undefined,
      nudgeOff: undefined,
      invoice: undefined,
      items: draft.items.map((item) => ({ ...item, id: newId() })),
      lang: getLang(),
    }, draft.number);
    go('customer');
    toast(tx('Copy made. Change what’s different.', 'Copia lista. Cambia lo que sea distinto.'));
  };

  const remove = () => {
    const gone = draft;
    const index = quotes.findIndex((q) => q.id === gone.id);
    update((st) => {
      const after = withQuotes(st, (list) => list.filter((q) => q.id !== gone.id));
      return { ...after, freeTools: { ...after.freeTools, quoteDraft: undefined } };
    });
    leaveTo('list');
    toast(tx(`Deleted ${gone.number}`, `Se borró ${gone.number}`), {
      label: tx('Undo', 'Deshacer'),
      run: () => update((st) => withQuotes(st, (list) => {
        if (list.some((q) => q.id === gone.id)) return list;
        const next = [...list];
        next.splice(Math.min(Math.max(index, 0), next.length), 0, gone);
        return next;
      })),
    });
  };

  /** Changes a saved quote, and the open copy only if it's still that one (an undo can land after they've moved on). */
  const patchQuote = (id: string, change: Partial<Quote>) => update((st) => {
    const current = st.freeTools?.quoteDraft;
    return {
      ...st,
      freeTools: {
        ...st.freeTools,
        quotes: (st.freeTools?.quotes ?? []).map((q) => (q.id === id ? { ...q, ...change } : q)),
        quoteDraft: current?.quote.id === id ? { ...current, quote: { ...current.quote, ...change } } : current,
      },
    };
  });

  // Marking it Sent starts the 3-day clock for a follow-up nudge.
  const setStatus = (status: QuoteStatus | undefined) => patchQuote(draft.id, status === 'sent' && draft.status !== 'sent'
    ? { status, sentAt: nowIso(), nudgedAt: undefined, nudgeOff: undefined }
    : { status });

  const dismissNudge = () => {
    const id = draft.id;
    patchQuote(id, { nudgeOff: true });
    toast(tx(`No more reminders for ${draft.number}`, `Sin más recordatorios para ${draft.number}`), {
      label: tx('Undo', 'Deshacer'),
      run: () => patchQuote(id, { nudgeOff: undefined }),
    });
  };

  const makeInvoice = () => {
    const invoice = draft.invoice ?? newInvoice(draft.number, nowIso());
    patchQuote(draft.id, { invoice });
    setPaper('invoice');
    window.scrollTo({ top: 0 });
    toast(tx(`Invoice ${invoice.number} ready`, `Factura ${invoice.number} lista`));
  };

  const setDue = (dueDays: DueDays) => {
    if (draft.invoice) patchQuote(draft.id, { invoice: { ...draft.invoice, dueDays } });
  };

  const setPaid = (paid: boolean) => {
    const before = draft.invoice;
    if (!before) return;
    const id = draft.id;
    patchQuote(id, { invoice: { ...before, paidAt: paid ? nowIso() : undefined } });
    if (paid) toast(tx('Marked as paid', 'Marcada como pagada'), { label: tx('Undo', 'Deshacer'), run: () => patchQuote(id, { invoice: before }) });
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
    customer: isSaved ? { step: 'preview', label: draft.number } : { step: 'list', label: tx('Quotes', 'Cotizaciones') },
    items: { step: 'customer', label: cap(personWord(kind.person)) },
    extras: { step: 'items', label: tx(`${cap(kind.visit)} details`, 'Detalles') },
    preview: { step: 'list', label: tx('Quotes', 'Cotizaciones') },
  };

  const customerDone = () => {
    const problem = !draft.customer.name.trim() ? tx('Add who it’s for first.', 'Primero agrega para quién es.')
      : askFrom && !fromName.trim() ? tx('Add who the quote is from.', 'Agrega de quién es la cotización.') : null;
    next(problem, () => {
      if (askFrom) saveFrom(fromName.trim());
      go('items');
    });
  };

  return (
    <main className={`p-screen ${s.screen}`}>
      {step === 'list' ? (
        <Link href={deskHref()} className="p-back" onClick={() => haptic()}>
          <Icon name="arrowLeft" size={18} />{deskLabel}
        </Link>
      ) : (
        <button type="button" className="p-back" onClick={() => back(backTo[step].step)}>
          <Icon name="arrowLeft" size={18} />{backTo[step].label}
        </button>
      )}

      {leaving && (
        <div className={s.confirm} role="alert">
          <p>{tx(`Throw away your changes to ${draft.number}?`, `¿Tirar tus cambios a ${draft.number}?`)}</p>
          <div className={s.confirmRow}>
            <Button variant="secondary" small onClick={() => setLeaving(null)}>{tx('Keep editing', 'Seguir editando')}</Button>
            <Button variant="ghost" small icon="trash" onClick={discard}>{tx('Discard changes', 'Descartar cambios')}</Button>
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
          eyebrow={draft.number
            ? tx(`Editing ${draft.number}`, `Editando ${draft.number}`)
            : record?.copyOf ? tx(`Copy of ${record.copyOf}`, `Copia de ${record.copyOf}`) : tx('New quote', 'Nueva cotización')}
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
            column={column}
            onCopied={(ok) => toast(ok ? tx('Copied', 'Copiado') : tx('Couldn’t copy. Try Text it or Email it instead.', 'No se pudo copiar. Mejor prueba Por mensaje o Por correo.'))}
            look={look}
            onLook={(next) => update((st) => ({ ...st, freeTools: { ...st.freeTools, quoteLook: { ...next, phone: undefined } } }))}
            ownerPhone={ownerPhone}
            onOwnerPhone={(quotePhone) => update((st) => ({ ...st, freeTools: { ...st.freeTools, quotePhone } }))}
            onLinkCopied={(ok) => toast(ok ? tx('Link copied', 'Enlace copiado') : tx('Couldn’t copy the link. Try Text link instead.', 'No se pudo copiar el enlace. Mejor prueba Mandar enlace.'))}
            onStatus={setStatus}
            invoice={shownInvoice}
            onPaper={setPaper}
            onNudged={() => patchQuote(draft.id, { nudgedAt: nowIso() })}
            onDismissNudge={dismissNudge}
            onMakeInvoice={makeInvoice}
            onDue={setDue}
            onPaid={setPaid}
            onEdit={() => go('customer')}
            onDuplicate={duplicate}
            onDelete={remove}
          />
          {createPortal(
            <div className="quote-print"><QuoteDoc quote={draft} from={from} column={column} look={look} invoice={shownInvoice} /></div>,
            document.body,
          )}
          <style>{PRINT_CSS}</style>
        </>
      )}
    </main>
  );
}

const statusLabel = (status: QuoteStatus) =>
  ({ sent: tr('Sent', 'Enviada'), accepted: tr('Accepted', 'Aceptada'), lost: tr('Lost', 'Perdida') })[status];
const showsPast = (q: Quote) => q.status !== 'accepted' && q.status !== 'lost' && pastGoodUntil(q);

function QuoteList({ quotes, draft, onNew, onResume, onOpen }: {
  quotes: Quote[]; draft: QuoteDraft | null; onNew: () => void; onResume: () => void; onOpen: (q: Quote) => void;
}) {
  const { tx } = useLang();
  const newestFirst = [...quotes].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const now = new Date();
  return (
    <>
      <header className="p-page-header">
        <span className="p-eyebrow">{tx('Quote maker · Free', 'Cotizador · Gratis')}</span>
        <h1 className="p-title">{tx('Quotes', 'Cotizaciones')}</h1>
        <p className="p-body-2">{tx('A clean quote in about a minute, ready to text, email or print.', 'Una cotización limpia en un minuto, lista para mandar por mensaje, correo o imprimir.')}</p>
      </header>
      <Button block icon="plus" onClick={onNew}>{tx('New quote', 'Nueva cotización')}</Button>
      {draft && (
        <div className={`p-list ${s.resume}`}>
          <Row
            icon="edit"
            title={tx('Pick up where you left off', 'Sigue donde te quedaste')}
            sub={draft.quote.customer.name.trim() || tx('No name yet', 'Sin nombre todavía')}
            chevron
            onClick={onResume}
          />
        </div>
      )}
      {newestFirst.length === 0 ? (
        <div className={`p-empty ${s.empty}`}>
          <span className={s.emptyIcon}><Icon name="receipt" size={24} /></span>
          <p>{tx('No quotes yet. Your saved ones show up here.', 'Todavía no hay cotizaciones. Las que guardes salen aquí.')}</p>
        </div>
      ) : (
        <section className="p-section">
          <div className="p-section-head"><h2 className="p-section-title">{tx('Saved', 'Guardadas')}</h2></div>
          <div className="p-list">
            {newestFirst.map((q) => (
              <Row
                key={q.id}
                title={<span className={s.rowTitle}>{q.customer.name}</span>}
                sub={(
                  <>
                    {q.number} · {formatDate(q.updatedAt)}{q.status && ` · ${statusLabel(q.status)}`}
                    {showsPast(q) && <span className={`p-badge p-badge--quiet ${s.rowBadge}`}>{tx('Past good-until', 'Ya venció')}</span>}
                    {needsNudge(q, now) && <span className={`p-badge p-badge--quiet ${s.rowBadge}`}>{tx('Nudge?', '¿Recordatorio?')}</span>}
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
function AmountField({ label, value, onChange, kind, placeholder, unit, optional }: {
  label: string; value: string; onChange: (v: string) => void; kind: AmountKind; placeholder: string;
  unit?: '$' | '%'; optional?: boolean;
}) {
  const { tx } = useLang();
  const problem = amountProblem(value, kind);
  return (
    <label className={s.field}>
      <span className={s.fieldLabel}>{label}{optional && <span className={s.optional}> · {tx('optional', 'opcional')}</span>}</span>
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
  const isPublic = useIsPublicTools();
  const { tx } = useLang();
  const set = (field: keyof Quote['customer'], value: string) => onChange({ ...quote, customer: { ...quote.customer, [field]: value } });
  return (
    <>
      <header className="p-page-header">
        <span className="p-eyebrow">{eyebrow}</span>
        <h1 className="p-title">{tx('Who’s it for?', '¿Para quién es?')}</h1>
        <p className="p-body-2">{tx('Just a name is fine. Phone or email fills in the send buttons.', 'Con un nombre basta. El teléfono o correo llenan los botones para mandarla.')}</p>
      </header>
      <form className={s.fields} onSubmit={(e) => { e.preventDefault(); onDone(); }}>
        {askFrom && (
          <div className={s.askFrom}>
            <TextField
              label={tx('What should the quote say it’s from?', '¿De quién debe decir que es la cotización?')}
              value={fromName}
              onChange={onFromName}
              placeholder="Rivera Home Repair"
              max={LIMITS.business}
              autoCapitalize="words"
            />
            <span className={s.hint}>
              {isPublic
                ? tx('Your business or your name. Asked once, saved on this device.', 'Tu negocio o tu nombre. Se pregunta una vez y se guarda en este dispositivo.')
                : tx('Your business or your name. Asked once, saved to your account.', 'Tu negocio o tu nombre. Se pregunta una vez y se guarda en tu cuenta.')}
            </span>
          </div>
        )}
        <TextField
          label={tx(`${cap(kind.person)} name`, `Nombre del ${personWord(kind.person)}`)}
          value={quote.customer.name}
          onChange={(v) => set('name', v)}
          placeholder="Sam Rivera"
          max={LIMITS.name}
          autoCapitalize="words"
        />
        <TextField label={tx('Phone', 'Teléfono')} value={quote.customer.phone} onChange={(v) => set('phone', v)} placeholder="(555) 010-0000" max={LIMITS.phone} type="tel" inputMode="tel" optional />
        <TextField label={tx('Email', 'Correo')} value={quote.customer.email} onChange={(v) => set('email', v)} placeholder="sam@example.com" max={LIMITS.email} type="email" inputMode="email" optional />
        <Button type="submit" block icon="arrowRight">{tx('Next', 'Siguiente')}</Button>
      </form>
    </>
  );
}

const units = (): { id: LineUnit; label: string }[] => [
  { id: 'flat', label: tr('Flat', 'Fijo') },
  { id: 'each', label: tr('Each', 'Por pieza') },
  { id: 'hour', label: tr('Hourly', 'Por hora') },
];

function ItemsStep({ quote, kind, hints, savedItems, onChange, onDone }: {
  quote: Quote; kind: Kind; hints: QuoteHints; savedItems: SavedItem[]; onChange: (q: Quote) => void; onDone: () => void;
}) {
  const { tx } = useLang();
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
        <span className="p-eyebrow">{tx(`For ${quote.customer.name.trim()}`, `Para ${quote.customer.name.trim()}`)}</span>
        <h1 className="p-title">{tx(`${cap(kind.visit)} details`, 'Lo que vas a cobrar')}</h1>
        <p className="p-body-2">{tx('One line for each thing you charge for.', 'Una línea por cada cosa que cobras.')}</p>
      </header>
      <form className={s.fields} onSubmit={(e) => { e.preventDefault(); onDone(); }}>
        {chips.length > 0 && (
          <div className={s.field}>
            <span className={s.fieldLabel}>{tx('Your items', 'Tus artículos')}</span>
            <span className={s.chips}>
              {chips.map((item) => <Chip key={item.description} onClick={() => addSaved(item)}>{savedItemLabel(item)}</Chip>)}
            </span>
          </div>
        )}
        {quote.items.map((item, i) => {
          const unit = unitOf(item);
          const tooBig = lineProblem(item);
          return (
            <div key={item.id} className={s.item} role="group" aria-label={tx(`Line ${i + 1}`, `Línea ${i + 1}`)}>
              <div className={s.itemHead}>
                <span>{tx(`Line ${i + 1}`, `Línea ${i + 1}`)}</span>
                {quote.items.length > 1 && (
                  <button type="button" className={s.itemRemove} onClick={() => removeItem(item.id)} aria-label={tx(`Remove line ${i + 1}`, `Quitar línea ${i + 1}`)}>
                    <Icon name="trash" size={16} />
                  </button>
                )}
              </div>
              <TextField
                label={tx('What it’s for', 'Qué es')}
                value={item.description}
                onChange={(v) => setItem(item.id, { description: v })}
                placeholder={i === 0 ? hints.first : hints.second}
                max={LIMITS.description}
                autoCapitalize="sentences"
                counter
              />
              <Segmented label={tx('Priced', 'Precio')} options={units()} value={unit} onChange={(v) => setItem(item.id, { unit: v })} />
              {unit === 'flat' ? (
                <AmountField label={tx('Price', 'Precio')} value={item.price} onChange={(v) => setItem(item.id, { price: v })} kind="price" placeholder="0.00" unit="$" />
              ) : (
                <div className={s.itemNumbers}>
                  <AmountField label={unit === 'hour' ? tx('Hours', 'Horas') : tx('Qty', 'Cant.')} value={item.qty} onChange={(v) => setItem(item.id, { qty: v })} kind="qty" placeholder="1" />
                  <AmountField label={unit === 'hour' ? tx('Per hour', 'Por hora') : tx('Price each', 'Precio c/u')} value={item.price} onChange={(v) => setItem(item.id, { price: v })} kind="price" placeholder="0.00" unit="$" />
                </div>
              )}
              {tooBig && <span className={s.problem} role="alert">{tooBig}</span>}
              <div className={s.toggleRow}>
                <span>{tx('Save as an item', 'Guardar como artículo')}</span>
                <Switch on={Boolean(item.keep)} onChange={(on) => setItem(item.id, { keep: on })} label={tx(`Save line ${i + 1} as an item`, `Guardar la línea ${i + 1} como artículo`)} />
              </div>
            </div>
          );
        })}
        <button type="button" className={s.addLine} onClick={() => { haptic(); addItem(); }}>
          <Icon name="plus" size={17} />{tx('Add a line', 'Agregar una línea')}
        </button>
        <p className={s.running}><span>Subtotal</span><strong>{formatMoney(subtotal)}</strong></p>
        <Button type="submit" block icon="arrowRight">{tx('Next', 'Siguiente')}</Button>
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

const amountModes = (): { id: AmountMode; label: string }[] => [
  { id: 'percent', label: tr('Percent', 'Porcentaje') },
  { id: 'flat', label: tr('Flat $', 'Fijo $') },
];
const docTypes = (): { id: DocType; label: string }[] => [
  { id: 'quote', label: tr('Quote', 'Cotización') },
  { id: 'estimate', label: tr('Estimate', 'Presupuesto') },
];
const VALID_CHOICES = ['14', '30', '60'];

/** A yes/no question; its fields only open once they say yes, so nothing looks like it has to be filled in. */
function Ask({ question, open, onToggle, children }: { question: string; open: boolean; onToggle: (on: boolean) => void; children: ReactNode }) {
  return (
    <div className={s.ask}>
      <div className={s.toggleRow}>
        <span>{question}</span>
        <Switch on={open} onChange={onToggle} label={question} />
      </div>
      {open && <div className={s.askBody}>{children}</div>}
    </div>
  );
}

function ExtrasStep({ quote, hints, onChange, onDone }: { quote: Quote; hints: QuoteHints; onChange: (q: Quote) => void; onDone: () => void }) {
  const { tx } = useLang();
  const t = totalsOf(quote);
  const percent = quote.deposit.mode === 'percent';
  const discount = quote.discount ?? { mode: 'percent' as const, value: '' };
  const offPercent = discount.mode === 'percent';
  // Each question starts open only if this quote already uses it.
  const [asked, setAsked] = useState(() => ({
    discount: discount.value.trim() !== '',
    tax: quote.taxPct.trim() !== '',
    deposit: quote.deposit.value.trim() !== '',
    notes: quote.notes.trim() !== '',
    days: !VALID_CHOICES.includes(quote.validDays.trim()),
  }));
  const ask = (key: keyof typeof asked, on: boolean, cleared: Partial<Quote>) => {
    setAsked((a) => ({ ...a, [key]: on }));
    // Saying no takes it back off the quote.
    if (!on) onChange({ ...quote, ...cleared });
  };
  return (
    <>
      <header className="p-page-header">
        <h1 className="p-title">{tx('The fine print', 'Los detalles finales')}</h1>
        <p className="p-body-2">{tx('Turn on only what you need.', 'Activa solo lo que necesites.')}</p>
      </header>
      <form className={s.fields} onSubmit={(e) => { e.preventDefault(); onDone(); }}>
        <div className={s.field}>
          <span className={s.fieldLabel}>{tx('Send it as', 'Mandarla como')}</span>
          <Segmented label={tx('Send it as', 'Mandarla como')} options={docTypes()} value={quote.docType ?? 'quote'} onChange={(docType) => onChange({ ...quote, docType })} />
          {quote.docType === 'estimate' && (
            <span className={s.hint}>
              {tx(`Adds “${estimateLine('en')}”`, `Agrega “${estimateLine(quoteLang(quote))}”`)}
            </span>
          )}
        </div>

        <Ask question={tx('Giving a discount?', '¿Vas a dar un descuento?')} open={asked.discount} onToggle={(on) => ask('discount', on, { discount: { mode: discount.mode, value: '' } })}>
          <Segmented
            label={tx('Discount as', 'Descuento en')}
            options={amountModes()}
            value={discount.mode}
            onChange={(mode) => onChange({ ...quote, discount: { mode, value: '' } })}
          />
          <AmountField
            label={offPercent ? tx('Percent off', 'Porcentaje de descuento') : tx('Amount off', 'Cantidad de descuento')}
            value={discount.value}
            onChange={(v) => onChange({ ...quote, discount: { ...discount, value: v } })}
            kind={discount.mode}
            placeholder={offPercent ? '10' : '25'}
            unit={offPercent ? '%' : '$'}
          />
          {t.discountOver && !amountProblem(discount.value, discount.mode) && (
            <span className={s.problem} role="alert">{tx(`More than the ${formatMoney(t.subtotal)} subtotal`, `Más que el subtotal de ${formatMoney(t.subtotal)}`)}</span>
          )}
        </Ask>

        <Ask question={tx('Adding sales tax?', '¿Vas a cobrar impuesto?')} open={asked.tax} onToggle={(on) => ask('tax', on, { taxPct: '' })}>
          <AmountField label={tx('Tax rate', 'Tasa de impuesto')} value={quote.taxPct} onChange={(v) => onChange({ ...quote, taxPct: v })} kind="percent" placeholder="8.625" unit="%" />
        </Ask>

        <Ask question={tx('Asking for a deposit?', '¿Vas a pedir un depósito?')} open={asked.deposit} onToggle={(on) => ask('deposit', on, { deposit: { mode: quote.deposit.mode, value: '' } })}>
          <Segmented
            label={tx('Deposit as', 'Depósito en')}
            options={amountModes()}
            value={quote.deposit.mode}
            onChange={(mode) => onChange({ ...quote, deposit: { mode, value: '' } })}
          />
          <AmountField
            label={percent ? tx('Percent of the total', 'Porcentaje del total') : tx('Amount', 'Cantidad')}
            value={quote.deposit.value}
            onChange={(v) => onChange({ ...quote, deposit: { ...quote.deposit, value: v } })}
            kind={quote.deposit.mode}
            placeholder={percent ? '10' : '100'}
            unit={percent ? '%' : '$'}
          />
          {t.depositOver && !amountProblem(quote.deposit.value, quote.deposit.mode) ? (
            <span className={s.problem} role="alert">{tx(`More than the ${formatMoney(t.total)} total`, `Más que el total de ${formatMoney(t.total)}`)}</span>
          ) : t.deposit > 0 && (
            <span className={s.hint}>{tx(`${formatMoney(t.deposit)} of ${formatMoney(t.total)} up front`, `${formatMoney(t.deposit)} de ${formatMoney(t.total)} por adelantado`)}</span>
          )}
          {depositNeedsStateNote(t) && !t.depositOver && (
            <span className={s.hint}>
              {tx(
                'Some states cap deposits on home repair work (California: 10% or $1,000, whichever is less). Check your state’s rule.',
                'Algunos estados ponen un límite a los depósitos en reparaciones del hogar (California: 10% o $1,000, lo que sea menor). Revisa la regla de tu estado.',
              )}
            </span>
          )}
        </Ask>

        <div className={s.field}>
          <span className={s.fieldLabel}>{tx('Price is good for', 'El precio vale por')}</span>
          <span className={s.chips}>
            {VALID_CHOICES.map((d) => (
              <Chip key={d} picked={!asked.days && quote.validDays.trim() === d} onClick={() => { setAsked((a) => ({ ...a, days: false })); onChange({ ...quote, validDays: d }); }}>{tx(`${d} days`, `${d} días`)}</Chip>
            ))}
            <Chip picked={asked.days} onClick={() => setAsked((a) => ({ ...a, days: true }))}>{tx('Other', 'Otro')}</Chip>
          </span>
          {asked.days && (
            <AmountField label={tx('Days', 'Días')} value={quote.validDays} onChange={(v) => onChange({ ...quote, validDays: v })} kind="days" placeholder="45" />
          )}
        </div>

        <Ask question={tx('Adding notes or terms?', '¿Vas a agregar notas o condiciones?')} open={asked.notes} onToggle={(on) => ask('notes', on, { notes: '' })}>
          <textarea
            aria-label={tx('Notes or terms', 'Notas o condiciones')}
            className={`p-field ${s.notes}`}
            value={quote.notes}
            maxLength={LIMITS.notes}
            placeholder={hints.notes}
            rows={3}
            onChange={(e) => onChange({ ...quote, notes: e.target.value })}
          />
          <Counter length={quote.notes.length} max={LIMITS.notes} />
        </Ask>

        <div className={s.toggleRow}>
          <span>{tx('Add “reply YES to book”', 'Agregar “responde SÍ para agendar”')}</span>
          <Switch
            on={replyYesOn(quote)}
            onChange={(replyYes) => onChange({ ...quote, replyYes })}
            label={tx('Add reply YES to book', 'Agregar responde SÍ para agendar')}
          />
        </div>

        <Button type="submit" block icon="receipt">
          {tx(`See the ${docTitle(quote, 'en').toLowerCase()}`, quote.docType === 'estimate' ? 'Ver el presupuesto' : 'Ver la cotización')}
        </Button>
      </form>
    </>
  );
}

/** Status changes go through a sheet and a confirm, so a stray tap can't mark a quote won or lost. */
function StatusField({ status, onStatus }: { status: QuoteStatus | undefined; onStatus: (status: QuoteStatus | undefined) => void }) {
  const { tx } = useLang();
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<QuoteStatus | 'none'>(status ?? 'none');
  const label = (id: QuoteStatus | 'none') => (id === 'none' ? tx('Not marked', 'Sin marcar') : statusLabel(id));
  const changed = choice !== (status ?? 'none');
  return (
    <>
      <div className={s.statusNow}>
        <span className={status ? s.statusSet : s.statusUnset}>{label(status ?? 'none')}</span>
        <Button variant="secondary" small onClick={() => { setChoice(status ?? 'none'); setOpen(true); }}>{tx('Change', 'Cambiar')}</Button>
      </div>
      <Sheet open={open} onClose={() => setOpen(false)} title={tx('Where does it stand?', '¿Cómo va?')}>
        <span className={s.chips} role="radiogroup" aria-label={tx('Where it stands', 'Cómo va')}>
          {(['none', 'sent', 'accepted', 'lost'] as const).map((id) => (
            <Chip key={id} picked={choice === id} onClick={() => setChoice(id)}>{label(id)}</Chip>
          ))}
        </span>
        <Button block disabled={!changed} onClick={() => { onStatus(choice === 'none' ? undefined : choice); setOpen(false); }}>
          {changed ? tx(`Mark as ${label(choice).toLowerCase()}`, `Marcar como ${label(choice).toLowerCase()}`) : tx('Pick one', 'Elige uno')}
        </Button>
      </Sheet>
    </>
  );
}

function PreviewStep({
  quote, from, column, look, onLook, ownerPhone, onOwnerPhone, onLinkCopied, onCopied, onStatus,
  invoice, onPaper, onNudged, onDismissNudge, onMakeInvoice, onDue, onPaid, onEdit, onDuplicate, onDelete,
}: {
  quote: Quote; from: QuoteFrom; column: string; look: QuoteLook; onLook: (look: QuoteLook) => void;
  ownerPhone: string; onOwnerPhone: (phone: string) => void; onLinkCopied: (ok: boolean) => void;
  onCopied: (ok: boolean) => void; onStatus: (status: QuoteStatus | undefined) => void;
  /** Set when the invoice is the paper on screen. */
  invoice: QuoteInvoice | undefined; onPaper: (paper: 'quote' | 'invoice') => void;
  onNudged: () => void; onDismissNudge: () => void; onMakeInvoice: () => void;
  onDue: (days: DueDays) => void; onPaid: (paid: boolean) => void;
  onEdit: () => void; onDuplicate: () => void; onDelete: () => void;
}) {
  const { tx, lang } = useLang();
  const text = quoteText(quote, from);
  const long = text.length > LONG_TEXT;
  const phone = quote.customer.phone.replace(/[^\d+]/g, '');
  const sms = `sms:${phone}?&body=${encodeURIComponent(text)}`;
  const [link, setLink] = useState('');
  // A mailto link can't carry an attachment, so the email leads with a link to the live quote card
  // and keeps the written version under it for anyone who won't tap links.
  const mailBody = link ? text.replace('\n\n', `\n\n${quoteLang(quote) === 'es' ? 'Ve tu' : 'See your'} ${docTitle(quote, quoteLang(quote)).toLowerCase()}: ${link}\n\n`) : text;
  const mail = `mailto:${encodeURIComponent(quote.customer.email)}?subject=${encodeURIComponent(emailSubject(quote, from))}&body=${encodeURIComponent(mailBody)}`;

  useEffect(() => {
    let live = true;
    quoteLink(window.location.origin, { quote, from, column, phone: ownerPhone, look }).then((made) => live && setLink(made), () => live && setLink(''));
    return () => { live = false; };
  }, [quote, from, column, ownerPhone, look]);

  // What the customer gets, so it's in the quote's language.
  const firstName = quote.customer.name.trim().split(/\s+/)[0];
  const title = docTitle(quote).toLowerCase();
  const linkText = quoteLang(quote) === 'es'
    ? `¡Hola${firstName ? `, ${firstName}` : ''}! Aquí está tu ${title} ${quote.number}${from.business ? ` de ${from.business}` : ''}: ${link}`
    : `${firstName ? `Hi ${firstName}! ` : 'Hi! '}Here’s your ${title} ${quote.number}${from.business ? ` from ${from.business}` : ''}: ${link}`;
  const linkSms = `sms:${phone}?&body=${encodeURIComponent(linkText)}`;

  const paperName = invoice ? tx('invoice', 'factura') : docTitle(quote, lang).toLowerCase();
  const paperSwitch = quote.invoice && (
    <div className={s.paperSwitch}>
      <Segmented
        label={tx('Show', 'Mostrar')}
        options={[{ id: 'quote', label: docTitle(quote, lang) }, { id: 'invoice', label: tx('Invoice', 'Factura') }]}
        value={invoice ? 'invoice' : 'quote'}
        onChange={onPaper}
      />
    </div>
  );

  if (invoice) {
    return (
      <>
        <header className="p-page-header">
          <span className="p-eyebrow">{invoice.number} · {quote.customer.name}</span>
          <h1 className="p-title-m">{tx(`Here’s your ${paperName}`, `Aquí está tu ${paperName}`)}</h1>
        </header>
        {paperSwitch}
        <QuoteDoc quote={quote} from={from} column={column} look={look} invoice={invoice} />
        <InvoicePanel quote={quote} invoice={invoice} from={from} onDue={onDue} onPaid={onPaid} />
        <div className={s.outs}>
          <Button variant="secondary" small icon="edit" onClick={onEdit}>{tx('Edit', 'Editar')}</Button>
          <Button variant="secondary" small icon="copy" onClick={onDuplicate}>{tx('Duplicate', 'Duplicar')}</Button>
          <Button variant="ghost" small icon="trash" onClick={onDelete}>{tx('Delete', 'Borrar')}</Button>
        </div>
      </>
    );
  }

  return (
    <>
      <header className="p-page-header">
        <span className="p-eyebrow">{quote.number} · {quote.customer.name}</span>
        <h1 className="p-title-m">{tx(`Here’s your ${paperName}`, `Aquí está tu ${paperName}`)}</h1>
      </header>

      {paperSwitch}
      {needsNudge(quote, new Date()) && <NudgePrompt quote={quote} from={from} link={link} onNudged={onNudged} onDismiss={onDismissNudge} />}
      {quote.status === 'accepted' && !quote.invoice && <InvoicePrompt quote={quote} onMake={onMakeInvoice} />}

      <TemplatePicker quote={quote} from={from} column={column} look={look} onLook={onLook} />
      <QuoteDoc quote={quote} from={from} column={column} look={look} />
      <BusinessInfo look={look} phone={ownerPhone} onLook={onLook} onPhone={onOwnerPhone} />

      <div className={s.actions}>
        <Button block icon="copy" onClick={async () => onCopied(await copyText(text))}>{tx('Copy', 'Copiar')}</Button>
        <div className={s.sendRow}>
          <a className="p-btn p-btn--secondary" href={sms} onClick={() => haptic()}>
            <Icon name="message" size={19} />{long ? tx('Text (long)', 'Mensaje (largo)') : tx('Text it', 'Por mensaje')}
          </a>
          <a className="p-btn p-btn--secondary" href={mail} onClick={() => haptic()}><Icon name="mail" size={19} />{tx('Email it', 'Por correo')}</a>
        </div>
        {long && <p className={s.hint}>{tx('That’s a long text. Email it or send the PDF so nothing gets cut off.', 'Es un mensaje largo. Mándalo por correo o manda el PDF para que no se corte nada.')}</p>}
        <Button variant="secondary" block icon="receipt" onClick={() => window.print()}>{tx('Print or save as PDF', 'Imprimir o guardar como PDF')}</Button>
      </div>

      <section className={s.linkCard} aria-label={tx('Send a link', 'Mandar un enlace')}>
        <span className={s.linkEyebrow}>{tx('New · Send a link', 'Nuevo · Manda un enlace')}</span>
        <p className={s.linkLede}>
          {tx('They open it on their phone and tap', 'Lo abren en su teléfono y tocan')}{' '}
          <strong>{quoteLang(quote) === 'es' ? 'Sí, agendar' : 'Yes, book it'}</strong>.{' '}
          {tx('Nothing to download, no account.', 'Nada que descargar, sin cuenta.')}
        </p>
        <TextField label={tx('Your number, for their Yes button', 'Tu número, para su botón de Sí')} value={ownerPhone} onChange={onOwnerPhone} placeholder="(555) 010-0000" max={LIMITS.phone} type="tel" inputMode="tel" optional />
        <div className={s.sendRow}>
          <a className="p-btn p-btn--secondary" href={link ? linkSms : undefined} aria-disabled={!link} onClick={() => haptic()}><Icon name="message" size={19} />{tx('Text link', 'Mandar enlace')}</a>
          <Button variant="secondary" icon="copy" disabled={!link} onClick={async () => onLinkCopied(await copyText(link))}>{tx('Copy link', 'Copiar enlace')}</Button>
        </div>
        {link && <a className={s.linkPeek} href={link} target="_blank" rel="noopener noreferrer">{tx('See what they’ll see', 'Ver lo que verán')}</a>}
      </section>

      <div className={`${s.field} ${s.status}`}>
        <span className={s.fieldLabel}>
          {tx('Where it stands', 'Cómo va')}
          {showsPast(quote) && <span className={`p-badge p-badge--quiet ${s.rowBadge}`}>{tx('Past good-until', 'Ya venció')}</span>}
        </span>
        <StatusField status={quote.status} onStatus={onStatus} />
      </div>

      <p className={s.jackLine}>{tx('Jack follows up on quotes so they don’t go quiet.', 'Jack les da seguimiento a las cotizaciones para que no se queden sin respuesta.')}</p>

      <div className={s.outs}>
        <Button variant="secondary" small icon="edit" onClick={onEdit}>{tx('Edit', 'Editar')}</Button>
        <Button variant="secondary" small icon="copy" onClick={onDuplicate}>{tx('Duplicate', 'Duplicar')}</Button>
        <Button variant="ghost" small icon="trash" onClick={onDelete}>{tx('Delete', 'Borrar')}</Button>
      </div>
    </>
  );
}
