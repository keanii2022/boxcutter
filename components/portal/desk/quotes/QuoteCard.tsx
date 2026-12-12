'use client';

// One sent quote as a card: a 5-step track, flips over into the invoice, gets a PAID stamp.
import { useState } from 'react';
import { Button, haptic } from '@/components/portal/ui';
import { money } from '@/lib/portal/pricing';
import { usePortal } from '@/lib/portal/store';
import { shortBusiness } from '@/lib/portal/trades';
import type { Quote } from '@/lib/portal/types';
import { useLang } from '@/lib/portal/lang';
import { TRACK, daysSince, dueLabel, isOverdue, quoteTotal, trackIndex, trackLabel, waitingNudge } from './quoteMath';
import s from './Quotes.module.css';

export interface QuoteActions {
  onAccepted: (q: Quote) => void;
  onInvoice: (q: Quote) => void;
  onPaid: (q: Quote) => void;
  onNudge: (q: Quote, chaserId: string | undefined, body: string, kind: 'follow-up' | 'reminder') => void;
}

function Track({ stage }: { stage: Quote['stage'] }) {
  const { tx } = useLang();
  const at = trackIndex(stage);
  return (
    <ol className={s.track} style={{ '--fill': Math.max(0, at) / (TRACK.length - 1) } as React.CSSProperties} aria-label={tx(`Progress: ${TRACK[at] ?? 'Draft'}`, `Progreso: ${TRACK[at] ? trackLabel(TRACK[at]) : 'Borrador'}`)}>
      {TRACK.map((step, i) => (
        <li key={step} data-done={i <= at} data-now={i === at}>
          <span className={s.trackDot} aria-hidden="true" />
          <span className={s.trackLabel}>{trackLabel(step)}</span>
        </li>
      ))}
    </ol>
  );
}

function NudgeBox({ q, onNudge }: { q: Quote; onNudge: QuoteActions['onNudge'] }) {
  const { state } = usePortal();
  const { tx } = useLang();
  const nudge = waitingNudge(q, shortBusiness(state.user?.business || 'Bright Paws'));
  if (!nudge) return null;
  return (
    <div className={s.nudge}>
      <p className={s.nudgeHead}>
        <span className={s.nudgeDot} aria-hidden="true" />
        {nudge.kind === 'follow-up'
          ? tx('No reply yet. Here’s a follow-up I wrote:', 'Sin respuesta todavía. Te escribí este seguimiento:')
          : tx('Past due. Here’s a polite reminder I wrote:', 'Ya venció. Te escribí este recordatorio amable:')}
      </p>
      <p className={s.nudgeBody}>{nudge.body}</p>
      <Button small icon="send" onClick={() => onNudge(q, nudge.chaserId, nudge.body, nudge.kind)}>
        {nudge.kind === 'follow-up' ? tx('Send follow-up', 'Enviar seguimiento') : tx('Send reminder', 'Enviar recordatorio')}
      </Button>
    </div>
  );
}

export function QuoteCard({ q, fresh, actions }: { q: Quote; fresh: boolean; actions: QuoteActions }) {
  const { tx, locale } = useLang();
  const [thunk, setThunk] = useState(false);
  const total = money(quoteTotal(q.items));
  const flipped = q.stage === 'invoiced' || q.stage === 'paid';
  const overdue = isOverdue(q);
  const summary = q.items.map((i) => (i.qty > 1 ? `${i.label} ×${i.qty}` : i.label)).join(', ');
  const lastSent = q.chasers.filter((c) => c.status === 'sent').at(-1);
  const sentDays = daysSince(q.sentAt ?? q.createdAt);
  // Undoing "Mark paid" brings the card back, so the stamp can thunk again next time.
  if (thunk && q.stage !== 'paid') setThunk(false);

  const quoteBadge =
    q.stage === 'accepted' ? <span className="p-badge p-badge--green">{tx('Said yes', 'Dijo que sí')}</span>
    : q.stage === 'declined' ? <span className="p-badge p-badge--quiet">{tx('Declined', 'Rechazada')}</span>
    : <span className="p-badge p-badge--quiet">{sentDays ? tx(`Sent ${sentDays}d ago`, `Enviada hace ${sentDays} d`) : tx('Sent today', 'Enviada hoy')}</span>;

  const invoiceBadge =
    q.stage === 'paid' ? <span className="p-badge p-badge--green">{tx('Paid', 'Pagada')}</span>
    : overdue ? <span className="p-badge p-badge--red">{tx(`${daysSince(q.invoicedAt ?? q.createdAt)} days unpaid`, `${daysSince(q.invoicedAt ?? q.createdAt)} días sin pagar`)}</span>
    : <span className="p-badge">{q.dueOn ? tx(`Due ${dueLabel(q.dueOn)}`, `Vence el ${dueLabel(q.dueOn)}`) : tx('Due soon', 'Vence pronto')}</span>;

  return (
    <li className={s.card} data-fresh={fresh} data-shake={thunk}>
      <div className={s.flipper} data-flipped={flipped}>
        <article className={`${s.face} ${s.faceFront}`} inert={flipped} aria-label={tx(`Quote ${q.number} for ${q.customerName}`, `Cotización ${q.number} para ${q.customerName}`)}>
          <div className={s.cardTop}>
            <span className={s.cardNum}>{tx('Quote', 'Cotización')} #{q.number}</span>
            {quoteBadge}
          </div>
          <div className={s.cardMain}>
            <h3 className={s.cardName}>{q.customerName}</h3>
            <span className={s.cardTotal}>{total}</span>
          </div>
          <p className={s.cardItems}>{summary}</p>
          <Track stage={q.stage} />
          {(q.stage === 'sent' || q.stage === 'opened') && <NudgeBox q={q} onNudge={actions.onNudge} />}
          {(q.stage === 'sent' || q.stage === 'opened') && (
            <button type="button" className={s.quietAction} onClick={() => { haptic(); actions.onAccepted(q); }}>{tx('Mark as yes', 'Marcar como sí')}</button>
          )}
          {q.stage === 'accepted' && (
            <Button block icon="receipt" onClick={() => actions.onInvoice(q)}>{tx('Turn into invoice', 'Convertir en factura')}</Button>
          )}
        </article>

        <article className={`${s.face} ${s.faceBack}`} inert={!flipped} aria-label={tx(`Invoice ${q.number} for ${q.customerName}`, `Factura ${q.number} para ${q.customerName}`)}>
          <div className={s.cardTop}>
            <span className={s.cardNum}>{tx('Invoice', 'Factura')} #{q.number}</span>
            {invoiceBadge}
          </div>
          <div className={s.cardMain}>
            <h3 className={s.cardName}>{q.customerName}</h3>
            <span className={s.cardTotal}>{total}</span>
          </div>
          <p className={s.cardItems}>
            {q.stage === 'paid' && q.paidAt
              ? tx('Paid ', 'Pagada el ') + new Date(q.paidAt).toLocaleDateString(locale, { month: 'short', day: 'numeric' })
              : q.dueOn
                ? tx(`Due ${dueLabel(q.dueOn)}`, `Vence el ${dueLabel(q.dueOn)}`) + (lastSent
                  ? daysSince(lastSent.at)
                    ? tx(` · reminder sent ${daysSince(lastSent.at)}d ago`, ` · recordatorio enviado hace ${daysSince(lastSent.at)} d`)
                    : tx(' · reminder sent today', ' · recordatorio enviado hoy')
                  : '')
                : summary}
          </p>
          <Track stage={q.stage} />
          {q.stage === 'invoiced' && <NudgeBox q={q} onNudge={actions.onNudge} />}
          {q.stage === 'invoiced' && (
            <Button
              block
              variant="secondary"
              icon="check"
              onClick={() => { setThunk(true); haptic(35); actions.onPaid(q); }}
            >
              {tx('Mark paid', 'Marcar pagada')} <span className={s.btnNote}>{tx('cash or check', 'efectivo o cheque')}</span>
            </Button>
          )}
          {q.stage === 'paid' && <span className={s.stamp} data-thunk={thunk} aria-hidden="true">{tx('Paid', 'Pagada')}</span>}
        </article>
      </div>
    </li>
  );
}
