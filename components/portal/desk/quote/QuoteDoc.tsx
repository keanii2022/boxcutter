import type { CSSProperties } from 'react';
import { useLang } from '@/lib/portal/lang';
import {
  bookLine, discountLabel, displayPhone, docTitle, dueText, estimateLine, filledItems, formatDate, formatMoney, invoiceTitle, invoiceTotals,
  percentLabel, priceLine, quoteLang, replyYesOn, totalsOf, validUntil, type Quote, type QuoteFrom, type QuoteLook,
} from '@/lib/portal/tools/quote';
import type { QuoteInvoice } from '@/lib/portal/tools/quoteFollowUp';
import { inkOn, templateOf } from './templates';
import s from './QuoteDoc.module.css';

/**
 * The quote as the customer sees it, in the owner's template, and the only thing on the page when printed.
 * Always in the language the quote was made in, whatever the owner's screen is set to.
 * Given an invoice, the same document becomes it: the balance sits where the total did and the booking lines drop off.
 */
export function QuoteDoc({ quote, from, column, look = {}, invoice }: {
  quote: Quote; from: QuoteFrom; column: string; look?: QuoteLook; invoice?: QuoteInvoice;
}) {
  // Subscribes to switches, so an older quote with no saved language follows the screen.
  useLang();
  const lang = quoteLang(quote);
  const say = (en: string, es: string) => (lang === 'es' ? es : en);
  const t = totalsOf(quote);
  const balance = invoice ? invoiceTotals(quote, invoice).balance : 0;
  const title = invoice ? invoiceTitle(lang) : docTitle(quote, lang);
  const bookable = !invoice && replyYesOn(quote);
  const { name, phone, email } = quote.customer;
  const heading = from.business || from.owner;
  const sender = [from.business ? from.owner : '', from.email].filter(Boolean).join(' · ');

  const template = templateOf(look.template);
  // The shipping label names its blocks like a parcel: From, To, Inside.
  const parcel = template.id === 'shipping';
  const accent = look.accent ?? template.accent;
  const align = look.align ?? template.align;
  const detailsAt = look.details ?? template.details;
  const license = look.license?.trim() ?? '';
  const details = [
    look.phone?.trim() ? displayPhone(look.phone) : '',
    // Owners type "Lic. 1234", "CSLB #1234" or just "1234"; only a bare number needs the word.
    license && (/^\W*\d/.test(license) ? `Lic. ${license}` : license),
    look.address?.trim() ?? '',
    look.website?.trim() ?? '',
  ].filter(Boolean);
  const detailLine = details.length > 0 && (
    <p className={s.details}>{details.map((d) => <span key={d}>{d}</span>)}</p>
  );

  return (
    <article
      className={`${s.doc} ${template.className}`}
      data-align={align}
      style={{ '--accent': accent, '--on-accent': inkOn(accent) } as CSSProperties}
      aria-label={`${title} ${quote.number}`}
    >
      <header className={s.head}>
        <div className={s.brand}>
          {parcel && <span className={s.label}>{say('From', 'De')}</span>}
          {/* A data URL the owner uploaded; next/image has nothing to optimize here. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {look.logo && <img className={s.logo} src={look.logo} alt="" />}
          <div className={s.brandText}>
            {heading && <h2 className={s.business}>{heading}</h2>}
            {sender && <p className={s.sender}>{sender}</p>}
            {detailsAt === 'top' && detailLine}
          </div>
        </div>
        <div className={s.number}>
          <span className={s.label}>{title}</span>
          <strong>{invoice?.number ?? (quote.number || say('Draft', 'Borrador'))}</strong>
        </div>
      </header>

      <div className={s.meta}>
        <div>
          <span className={s.label}>{parcel ? say('To', 'Para') : say('For', 'Para')}</span>
          <p className={s.strong}>{name.trim()}</p>
          {phone.trim() && <p>{phone.trim()}</p>}
          {email.trim() && <p>{email.trim()}</p>}
        </div>
        <div className={s.dates}>
          <span className={s.label}>{say('Date', 'Fecha')}</span>
          <p>{formatDate(invoice?.createdAt ?? quote.updatedAt, lang)}</p>
          {invoice ? (
            <>
              <span className={s.label}>{say('Due', 'Vence')}</span>
              <p>{dueText(invoice, lang)}</p>
            </>
          ) : (
            <>
              <span className={s.label}>{say('Good until', 'Vigente hasta')}</span>
              <p>{formatDate(validUntil(quote), lang)}</p>
            </>
          )}
        </div>
      </div>

      <div className={s.items} role="table" aria-label={say(`${title} lines`, `${title}: líneas`)}>
        <div className={s.itemsHead} role="row">
          <span role="columnheader">{parcel ? say('Inside', 'Contenido') : column}</span>
          <span role="columnheader">{say('Amount', 'Importe')}</span>
        </div>
        {filledItems(quote).map((item) => {
          const { each, amount } = priceLine(item, lang);
          return (
            <div key={item.id} className={s.item} role="row">
              <span role="cell">
                {item.description.trim()}
                {each && <small>{each}</small>}
              </span>
              <span role="cell" className={s.amount}>{amount}</span>
            </div>
          );
        })}
      </div>

      <dl className={s.totals}>
        {(t.tax > 0 || t.discount > 0) && <div><dt>Subtotal</dt><dd>{formatMoney(t.subtotal)}</dd></div>}
        {t.discount > 0 && <div><dt>{discountLabel(t, lang)}</dt><dd>−{formatMoney(t.discount)}</dd></div>}
        {t.tax > 0 && <div><dt>{say('Tax', 'Impuesto')} ({percentLabel(t.taxPct, lang)})</dt><dd>{formatMoney(t.tax)}</dd></div>}
        {invoice ? (
          <>
            {(t.deposit > 0 || invoice.paidAt) && <div><dt>Total</dt><dd>{formatMoney(t.total)}</dd></div>}
            {t.deposit > 0 && <div><dt>{say('Deposit paid', 'Depósito pagado')}</dt><dd>−{formatMoney(t.deposit)}</dd></div>}
            <div className={s.total}><dt>{say('Balance due', 'Saldo a pagar')}</dt><dd>{formatMoney(balance)}</dd></div>
          </>
        ) : (
          <>
            <div className={s.total}><dt>Total</dt><dd>{formatMoney(t.total)}</dd></div>
            {t.deposit > 0 && <div className={s.deposit}><dt>{say('Deposit due', 'Depósito a pagar')}</dt><dd>{formatMoney(t.deposit)}</dd></div>}
          </>
        )}
      </dl>

      {invoice?.paidAt && <p className={s.small}>{say(`Paid on ${formatDate(invoice.paidAt, lang)}`, `Pagada el ${formatDate(invoice.paidAt, lang)}`)}</p>}
      {!invoice && quote.docType === 'estimate' && <p className={s.small}>{estimateLine(lang)}</p>}

      {quote.notes.trim() && (
        <div className={s.notes}>
          <span className={s.label}>{say('Notes', 'Notas')}</span>
          <p>{quote.notes.trim()}</p>
        </div>
      )}

      {(bookable || (detailsAt === 'bottom' && detailLine)) && (
        <footer className={s.foot}>
          {bookable && <p className={s.small}>{bookLine(from, lang)}</p>}
          {detailsAt === 'bottom' && detailLine}
        </footer>
      )}

      <p className={s.made}>
        <a href="https://boxcuttersf.com" target="_blank" rel="noopener">{say('Made with Boxcutter', 'Hecho con Boxcutter')}</a>
      </p>
    </article>
  );
}
