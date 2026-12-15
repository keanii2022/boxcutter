'use client';

// After a quote goes out: the follow-up nudge when it's gone quiet, and the invoice once it's won.
// Nothing here sends on its own; every message opens in the owner's own texting or email app first.
import { useState } from 'react';
import { Icon } from '@/components/portal/Icon';
import { Button, Chip, haptic, Sheet, useToast } from '@/components/portal/ui';
import { useLang } from '@/lib/portal/lang';
import {
  docTitle, formatDate, invoiceSubject, invoiceText, LONG_TEXT, quoteLang, type Quote, type QuoteFrom,
} from '@/lib/portal/tools/quote';
import { daysSince, DUE_CHOICES, nudgeMessage, type DueDays, type QuoteInvoice } from '@/lib/portal/tools/quoteFollowUp';
import s from './Quote.module.css';

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

const firstName = (quote: Quote) => quote.customer.name.trim().split(/\s+/)[0];
const phoneOf = (quote: Quote) => quote.customer.phone.replace(/[^\d+]/g, '');

export function NudgePrompt({ quote, from, link, onNudged, onDismiss }: {
  quote: Quote; from: QuoteFrom; link: string; onNudged: () => void; onDismiss: () => void;
}) {
  const { tx } = useLang();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const name = firstName(quote);
  const days = daysSince(quote.sentAt ?? quote.updatedAt, new Date());
  const lang = quoteLang(quote);
  const subject = lang === 'es'
    ? `Seguimiento: ${docTitle(quote, lang)} ${quote.number}`
    : `Following up: ${docTitle(quote, lang)} ${quote.number}`;

  const start = () => {
    haptic();
    setText(nudgeMessage({
      customerName: quote.customer.name, number: quote.number, docType: quote.docType, firstItem: quote.items[0]?.description ?? '',
      link, owner: from.owner, business: from.business, lang,
    }));
    setOpen(true);
  };
  const sent = () => {
    haptic();
    setOpen(false);
    onNudged();
  };

  return (
    <>
      <div className={s.prompt} role="status">
        <p>
          <strong>{tx(`${name} hasn’t said yes in ${days} days.`, `${name} no ha dicho que sí en ${days} días.`)}</strong>{' '}
          {tx('Send a nudge?', '¿Le mandas un recordatorio?')}
        </p>
        <div className={s.promptRow}>
          <Button small icon="send" onClick={start}>{tx('Write a nudge', 'Escribir recordatorio')}</Button>
          <Button variant="ghost" small onClick={onDismiss}>{tx('Dismiss', 'Descartar')}</Button>
        </div>
      </div>
      <Sheet open={open} onClose={() => setOpen(false)} title={tx(`Nudge ${name}`, `Recordatorio para ${name}`)}>
        <div className={s.sheetBody}>
          <textarea
            aria-label={tx('Your message', 'Tu mensaje')}
            className={`p-field ${s.notes}`}
            value={text}
            rows={7}
            onChange={(e) => setText(e.target.value)}
          />
          <span className={s.hint}>{tx('Change anything you like. Nothing goes out until you send it.', 'Cambia lo que quieras. No se manda nada hasta que tú lo mandes.')}</span>
          <div className={s.sendRow}>
            <a className="p-btn p-btn--secondary" href={`sms:${phoneOf(quote)}?&body=${encodeURIComponent(text)}`} onClick={sent}>
              <Icon name="message" size={19} />{tx('Text it', 'Por mensaje')}
            </a>
            <a
              className="p-btn p-btn--secondary"
              href={`mailto:${encodeURIComponent(quote.customer.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`}
              onClick={sent}
            >
              <Icon name="mail" size={19} />{tx('Email it', 'Por correo')}
            </a>
          </div>
          <Button
            variant="secondary"
            block
            icon="copy"
            onClick={async () => {
              const ok = await copyText(text);
              toast(ok ? tx('Copied', 'Copiado') : tx('Couldn’t copy. Try Text it or Email it instead.', 'No se pudo copiar. Mejor prueba Por mensaje o Por correo.'));
              if (ok) sent();
            }}
          >
            {tx('Copy', 'Copiar')}
          </Button>
        </div>
      </Sheet>
    </>
  );
}

export function InvoicePrompt({ quote, onMake }: { quote: Quote; onMake: () => void }) {
  const { tx } = useLang();
  const name = firstName(quote);
  return (
    <div className={s.prompt}>
      <p>
        <strong>{tx(`${name} said yes.`, `${name} dijo que sí.`)}</strong>{' '}
        {tx('When the work’s done, bill it straight from this quote.', 'Cuando termines el trabajo, cóbralo directo de esta cotización.')}
      </p>
      <div className={s.promptRow}>
        <Button small icon="receipt" onClick={onMake}>{tx('Turn into invoice', 'Convertir en factura')}</Button>
      </div>
    </div>
  );
}

const dueLabel = (days: DueDays, tx: (en: string, es: string) => string) =>
  days === 0 ? tx('On receipt', 'Al recibirla') : tx(`${days} days`, `${days} días`);

/** Due date, sending and payment for the invoice. Sends by text, email or PDF only: the customer link is the quote's. */
export function InvoicePanel({ quote, invoice, from, onDue, onPaid }: {
  quote: Quote; invoice: QuoteInvoice; from: QuoteFrom; onDue: (days: DueDays) => void; onPaid: (paid: boolean) => void;
}) {
  const { tx } = useLang();
  const text = invoiceText(quote, invoice, from);
  const long = text.length > LONG_TEXT;
  const sms = `sms:${phoneOf(quote)}?&body=${encodeURIComponent(text)}`;
  const mail = `mailto:${encodeURIComponent(quote.customer.email)}?subject=${encodeURIComponent(invoiceSubject(quote, invoice, from))}&body=${encodeURIComponent(text)}`;

  return (
    <>
      {!invoice.paidAt && (
        <div className={`${s.field} ${s.status}`}>
          <span className={s.fieldLabel}>{tx('Due', 'Vence')}</span>
          <span className={s.chips} role="radiogroup" aria-label={tx('When it’s due', 'Cuándo vence')}>
            {DUE_CHOICES.map((days) => (
              <Chip key={days} picked={invoice.dueDays === days} onClick={() => onDue(days)}>{dueLabel(days, tx)}</Chip>
            ))}
          </span>
        </div>
      )}

      <div className={s.actions}>
        <div className={s.sendRow}>
          <a className="p-btn p-btn--secondary" href={sms} onClick={() => haptic()}>
            <Icon name="message" size={19} />{long ? tx('Text (long)', 'Mensaje (largo)') : tx('Text it', 'Por mensaje')}
          </a>
          <a className="p-btn p-btn--secondary" href={mail} onClick={() => haptic()}><Icon name="mail" size={19} />{tx('Email it', 'Por correo')}</a>
        </div>
        {long && <p className={s.hint}>{tx('That’s a long text. Email it or send the PDF so nothing gets cut off.', 'Es un mensaje largo. Mándalo por correo o manda el PDF para que no se corte nada.')}</p>}
        <Button variant="secondary" block icon="receipt" onClick={() => window.print()}>{tx('Print or save as PDF', 'Imprimir o guardar como PDF')}</Button>
      </div>

      <div className={`${s.field} ${s.status}`}>
        <span className={s.fieldLabel}>{tx('Payment', 'Pago')}</span>
        {invoice.paidAt ? (
          <div className={s.paid}>
            <span>{tx(`Paid on ${formatDate(invoice.paidAt)}`, `Pagada el ${formatDate(invoice.paidAt)}`)}</span>
            <Button variant="ghost" small onClick={() => onPaid(false)}>{tx('Mark unpaid', 'Marcar sin pagar')}</Button>
          </div>
        ) : (
          <Button variant="secondary" block icon="check" onClick={() => onPaid(true)}>{tx('Mark as paid', 'Marcar como pagada')}</Button>
        )}
      </div>
    </>
  );
}
