'use client';

// Quotes and invoices: hold the mic and say the job, watch the quote print, slide to send.
// Sent quotes live below as cards that move Sent → Opened → Accepted → Invoiced → Paid.
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@/components/portal/Icon';
import { Button, haptic, useToast } from '@/components/portal/ui';
import { SWEEP_POOL } from '@/lib/portal/desk/sweep';
import { money } from '@/lib/portal/pricing';
import { newId, nowIso, usePortal } from '@/lib/portal/store';
import { tradeOf, TRADE_WORDS } from '@/lib/portal/trades';
import type { LineItem, Quote } from '@/lib/portal/types';
import { parseQuote, type KnownPerson } from './parseQuote';
import { QuoteCard, type QuoteActions } from './QuoteCard';
import { dueLabel, firstName, prefersReducedMotion, quoteTotal } from './quoteMath';
import { Receipt, type Draft } from './Receipt';
import { SlideToSend } from './SlideToSend';
import { useHoldToTalk } from './useHoldToTalk';
import s from './Quotes.module.css';

const SEND_MS = 1150;
const INVOICE_DUE_DAYS = 14;
const FIRST_NUMBER = 1030;

function MicGlyph() {
  return (
    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" />
    </svg>
  );
}

export function Quotes() {
  const { state, update, logActivity } = usePortal();
  const toast = useToast();
  const quotes = state.desk.quotes;
  const trade = tradeOf(state.user);
  const samples = TRADE_WORDS[trade].quoteExamples;
  const qbConnected = state.connections.some((c) => c.account === 'quickbooks' && c.status === 'connected');

  const [draft, setDraft] = useState<Draft | null>(null);
  const [typed, setTyped] = useState('');
  const [miss, setMiss] = useState('');
  const [sending, setSending] = useState(false);
  const [freshId, setFreshId] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const ring = useRef<HTMLSpanElement>(null);

  const people = useMemo<KnownPerson[]>(() => {
    const kept = state.desk.customers.filter((c) => c.kept);
    const names = new Set(kept.map((c) => c.name));
    return [...kept, ...SWEEP_POOL.filter((c) => !names.has(c.name))];
  }, [state.desk.customers]);

  const nextNumber = Math.max(FIRST_NUMBER - 1, ...quotes.map((q) => q.number)) + 1;

  const build = (said: string) => {
    const text = said.trim();
    if (!text) return;
    const parsed = parseQuote(text, people, trade);
    if (!parsed.items.length) {
      setMiss(TRADE_WORDS[trade].quoteMiss);
      return;
    }
    setMiss('');
    haptic(10);
    setDraft({ id: newId(), number: nextNumber, spoken: text, ...parsed });
  };

  const talk = useHoldToTalk(ring, build);
  const listening = talk.status === 'listening';
  const micOff = talk.status === 'unsupported' || talk.status === 'denied';

  // A sample chip "says" its words one by one, like the mic would, then builds the quote.
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const playSample = (text: string) => {
    if (playing || listening) return;
    haptic();
    setMiss('');
    setPlaying(true);
    const words = text.split(' ');
    const step = prefersReducedMotion() ? 0 : 110;
    words.forEach((_, i) => {
      timers.current.push(setTimeout(() => talk.setTranscript(words.slice(0, i + 1).join(' ')), i * step));
    });
    timers.current.push(setTimeout(() => { setPlaying(false); build(text); }, words.length * step + 280));
  };

  const patchQuote = (id: string, change: (q: Quote) => Quote) =>
    update((st) => ({ ...st, desk: { ...st.desk, quotes: st.desk.quotes.map((q) => (q.id === id ? change(q) : q)) } }));

  const send = () => {
    if (!draft || sending) return;
    setSending(true);
    const sent: Quote = {
      id: newId(), number: draft.number, customerName: draft.customerName.trim(), customerId: draft.customerId,
      spoken: draft.spoken, items: draft.items, stage: 'sent', createdAt: nowIso(), sentAt: nowIso(), chasers: [],
    };
    timers.current.push(setTimeout(() => {
      update((st) => ({ ...st, desk: { ...st.desk, quotes: [sent, ...st.desk.quotes] } }));
      logActivity('sent', `Sent quote #${sent.number} to ${sent.customerName}, ${money(quoteTotal(sent.items))}`);
      haptic(28);
      toast(`Quote #${sent.number} is on its way to ${firstName(sent.customerName)}`);
      setFreshId(sent.id);
      setDraft(null);
      setSending(false);
      setTyped('');
      talk.setTranscript('');
    }, prefersReducedMotion() ? 250 : SEND_MS));
  };

  const setItems = (items: LineItem[], removed?: { item: LineItem; index: number }) => {
    setDraft((d) => (d ? { ...d, items } : d));
    if (removed) {
      toast(`Removed ${removed.item.label.toLowerCase()}`, {
        label: 'Undo',
        run: () => setDraft((d) => {
          if (!d || d.items.some((i) => i.id === removed.item.id)) return d;
          const back = [...d.items];
          back.splice(Math.min(removed.index, back.length), 0, removed.item);
          return { ...d, items: back };
        }),
      });
    }
  };

  const actions: QuoteActions = {
    onAccepted: (q) => {
      patchQuote(q.id, (x) => ({ ...x, stage: 'accepted', acceptedAt: nowIso() }));
      logActivity('system', `${q.customerName} said yes to quote #${q.number}`);
      toast(`Nice. ${firstName(q.customerName)} said yes`);
    },
    onInvoice: (q) => {
      const dueOn = new Date(Date.now() + INVOICE_DUE_DAYS * 86_400_000).toISOString().slice(0, 10);
      patchQuote(q.id, (x) => ({ ...x, stage: 'invoiced', invoicedAt: nowIso(), dueOn }));
      logActivity('sent', `Sent invoice #${q.number} to ${q.customerName}, due ${dueLabel(dueOn)}`);
      toast(`Invoice #${q.number} sent, due ${dueLabel(dueOn)}`);
    },
    onPaid: (q) => {
      patchQuote(q.id, (x) => ({ ...x, stage: 'paid', paidAt: nowIso() }));
      logActivity('system', `Marked invoice #${q.number} paid, ${money(quoteTotal(q.items))} from ${q.customerName}`);
      toast(`${money(quoteTotal(q.items))} from ${firstName(q.customerName)}, paid`, {
        label: 'Undo',
        run: () => patchQuote(q.id, (x) => ({ ...x, stage: 'invoiced', paidAt: undefined })),
      });
    },
    onNudge: (q, chaserId, body, kind) => {
      const at = nowIso();
      patchQuote(q.id, (x) => ({
        ...x,
        chasers: chaserId
          ? x.chasers.map((c) => (c.id === chaserId ? { ...c, status: 'sent', at } : c))
          : [...x.chasers, { id: newId(), at, body, status: 'sent' }],
      }));
      logActivity('sent', kind === 'follow-up'
        ? `Sent ${q.customerName} a follow-up on quote #${q.number}`
        : `Sent ${q.customerName} a reminder for invoice #${q.number}`);
      toast(kind === 'follow-up' ? `Follow-up sent to ${firstName(q.customerName)}` : `Reminder sent to ${firstName(q.customerName)}`);
    },
  };

  const words = talk.transcript ? talk.transcript.split(/\s+/) : [];
  const status = listening ? 'Listening. Let go when you’re done.'
    : talk.status === 'unsupported' ? 'Voice isn’t available in this browser. Type it below.'
    : talk.status === 'denied' ? 'The mic is off for this page. Type it below.'
    : 'Hold to talk';
  const sorted = [...quotes].sort((a, b) => b.number - a.number);
  const canSend = !!draft && draft.items.length > 0 && !!draft.customerName.trim();

  return (
    <main className={`p-screen ${s.screen}`}>
      <Link href="/portal/desk" className="p-back" onClick={() => haptic()}>
        <Icon name="arrowLeft" size={18} />Desk
      </Link>
      <header className="p-page-header">
        <span className="p-eyebrow">Quotes</span>
        <h1 className="p-title">What’s the job?</h1>
        <p className="p-body-2">Say the job out loud. I’ll write it up and keep track until it’s paid.</p>
      </header>

      {!qbConnected && (
        <Link href="/portal/connect" className={s.qbLine}>
          <Icon name="book" size={17} />
          <span>Connect QuickBooks so quotes and invoices sync</span>
          <Icon name="chevronRight" size={15} />
        </Link>
      )}

      <section className={s.hero} aria-label="New quote">
        {draft ? (
          <div className={s.draftArea}>
            <Receipt
              key={draft.id}
              draft={draft}
              sending={sending}
              onItems={setItems}
              onName={(customerName) => setDraft((d) => (d ? { ...d, customerName, customerId: undefined } : d))}
            />
            <div className={s.sendArea} data-hidden={sending}>
              {draft.items.length > 0 && !draft.customerName.trim() && <p className={s.sendHint}>Add who it’s for, then slide.</p>}
              <SlideToSend label={qbConnected ? 'Slide to send from QuickBooks' : 'Slide to send'} disabled={!canSend || sending} onSend={send} />
              <Button variant="ghost" onClick={() => { setDraft(null); talk.setTranscript(''); }} disabled={sending}>Start over</Button>
            </div>
          </div>
        ) : (
          <>
            <p className={s.transcript} aria-live="polite" data-empty={!words.length}>
              {words.length
                ? words.map((w, i) => <span key={i} className={s.word}>{w} </span>)
                : `“${samples[0]}”`}
            </p>

            <div className={s.micWrap} data-on={listening} data-off={micOff}>
              <span ref={ring} className={s.ring} aria-hidden="true" />
              <span className={s.ring2} aria-hidden="true" />
              <button
                type="button"
                className={s.mic}
                aria-label="Hold to talk"
                aria-pressed={listening}
                disabled={micOff || playing}
                onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); haptic(12); talk.start(); }}
                onPointerUp={() => talk.stop()}
                onPointerCancel={() => talk.stop()}
                onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); talk.start(); } }}
                onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') talk.stop(); }}
                onContextMenu={(e) => e.preventDefault()}
              >
                <MicGlyph />
              </button>
            </div>
            <p className={s.micStatus}>{status}</p>
            {(talk.hint || miss) && <p className={s.hint} role="status">{miss || talk.hint}</p>}

            <form
              className={s.typeRow}
              onSubmit={(e) => { e.preventDefault(); talk.setTranscript(typed); build(typed); }}
            >
              <input
                className="p-field"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder="Type it instead"
                aria-label="Type the job instead"
                enterKeyHint="go"
              />
              <button type="submit" className={s.typeGo} aria-label="Write the quote" disabled={!typed.trim()}>
                <Icon name="arrowRight" size={20} />
              </button>
            </form>

            <div className={s.samples} aria-label="Try one">
              {samples.map((t) => (
                <button key={t} type="button" className="p-chip" onClick={() => playSample(t)} disabled={playing || listening}>{t}</button>
              ))}
            </div>
          </>
        )}
      </section>

      <section className="p-section" aria-label="Your quotes">
        <div className="p-section-head"><h2 className="p-section-title">Your quotes</h2></div>
        {sorted.length ? (
          <ul className={s.stack}>
            {sorted.map((q) => <QuoteCard key={q.id} q={q} fresh={q.id === freshId} actions={actions} />)}
          </ul>
        ) : (
          <div className="p-empty">
            <span className="p-empty-icon"><Icon name="receipt" /></span>
            <p>Your sent quotes show up here.</p>
          </div>
        )}
      </section>
    </main>
  );
}
