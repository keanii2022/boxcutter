import {
  bookLine, discountLabel, docTitle, ESTIMATE_LINE, filledItems, formatDate, formatMoney, percentLabel, priceLine, replyYesOn,
  totalsOf, validUntil, type Quote, type QuoteFrom,
} from '@/lib/portal/tools/quote';
import s from './Quote.module.css';

/** The quote as the customer sees it: paper-white on screen, and the only thing on the page when printed. */
export function QuoteDoc({ quote, from, column }: { quote: Quote; from: QuoteFrom; column: string }) {
  const t = totalsOf(quote);
  const title = docTitle(quote);
  const { name, phone, email } = quote.customer;
  const heading = from.business || from.owner;
  const sender = [from.business ? from.owner : '', from.email].filter(Boolean).join(' · ');

  return (
    <article className={s.doc} aria-label={`${title} ${quote.number}`}>
      <header className={s.docHead}>
        <div>
          {heading && <h2 className={s.docBusiness}>{heading}</h2>}
          {sender && <p className={s.docSender}>{sender}</p>}
        </div>
        <div className={s.docNumber}>
          <span className={s.docLabel}>{title}</span>
          <strong>{quote.number || 'Draft'}</strong>
        </div>
      </header>

      <div className={s.docMeta}>
        <div>
          <span className={s.docLabel}>For</span>
          <p className={s.docStrong}>{name.trim()}</p>
          {phone.trim() && <p>{phone.trim()}</p>}
          {email.trim() && <p>{email.trim()}</p>}
        </div>
        <div className={s.docDates}>
          <span className={s.docLabel}>Date</span>
          <p>{formatDate(quote.updatedAt)}</p>
          <span className={s.docLabel}>Good until</span>
          <p>{formatDate(validUntil(quote))}</p>
        </div>
      </div>

      <div className={s.docItems} role="table" aria-label={`${title} lines`}>
        <div className={s.docItemsHead} role="row">
          <span role="columnheader">{column}</span>
          <span role="columnheader">Amount</span>
        </div>
        {filledItems(quote).map((item) => {
          const { each, amount } = priceLine(item);
          return (
            <div key={item.id} className={s.docItem} role="row">
              <span role="cell">
                {item.description.trim()}
                {each && <small>{each}</small>}
              </span>
              <span role="cell" className={s.docAmount}>{amount}</span>
            </div>
          );
        })}
      </div>

      <dl className={s.docTotals}>
        {(t.tax > 0 || t.discount > 0) && <div><dt>Subtotal</dt><dd>{formatMoney(t.subtotal)}</dd></div>}
        {t.discount > 0 && <div><dt>{discountLabel(t)}</dt><dd>−{formatMoney(t.discount)}</dd></div>}
        {t.tax > 0 && <div><dt>Tax ({percentLabel(t.taxPct)})</dt><dd>{formatMoney(t.tax)}</dd></div>}
        <div className={s.docTotal}><dt>Total</dt><dd>{formatMoney(t.total)}</dd></div>
        {t.deposit > 0 && <div className={s.docDeposit}><dt>Deposit due</dt><dd>{formatMoney(t.deposit)}</dd></div>}
      </dl>

      {quote.docType === 'estimate' && <p className={s.docSmall}>{ESTIMATE_LINE}</p>}

      {quote.notes.trim() && (
        <div className={s.docNotes}>
          <span className={s.docLabel}>Notes</span>
          <p>{quote.notes.trim()}</p>
        </div>
      )}

      {replyYesOn(quote) && <p className={`${s.docSmall} ${s.docBook}`}>{bookLine(from)}</p>}
    </article>
  );
}
