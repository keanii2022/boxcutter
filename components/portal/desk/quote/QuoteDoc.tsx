import {
  filledItems, formatDate, formatMoney, percentLabel, priceLine, totalsOf, validUntil, type Quote, type QuoteFrom,
} from '@/lib/portal/tools/quote';
import s from './Quote.module.css';

/** The quote as the customer sees it: paper-white on screen, and the only thing on the page when printed. */
export function QuoteDoc({ quote, from, visit }: { quote: Quote; from: QuoteFrom; visit: string }) {
  const t = totalsOf(quote);
  const { name, phone, email } = quote.customer;
  const sender = [from.owner, from.email].filter(Boolean).join(' · ');

  return (
    <article className={s.doc} aria-label={`Quote ${quote.number}`}>
      <header className={s.docHead}>
        <div>
          <h2 className={s.docBusiness}>{from.business || from.owner || 'Your business'}</h2>
          {sender && <p className={s.docSender}>{sender}</p>}
        </div>
        <div className={s.docNumber}>
          <span className={s.docLabel}>Quote</span>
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

      <div className={s.docItems} role="table" aria-label={`${visit} details`}>
        <div className={s.docItemsHead} role="row">
          <span role="columnheader">{visit}</span>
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
        {t.tax > 0 && (
          <>
            <div><dt>Subtotal</dt><dd>{formatMoney(t.subtotal)}</dd></div>
            <div><dt>Tax ({percentLabel(t.taxPct)})</dt><dd>{formatMoney(t.tax)}</dd></div>
          </>
        )}
        <div className={s.docTotal}><dt>Total</dt><dd>{formatMoney(t.total)}</dd></div>
        {t.deposit > 0 && <div className={s.docDeposit}><dt>Deposit due</dt><dd>{formatMoney(t.deposit)}</dd></div>}
      </dl>

      {quote.notes.trim() && (
        <div className={s.docNotes}>
          <span className={s.docLabel}>Notes</span>
          <p>{quote.notes.trim()}</p>
        </div>
      )}
    </article>
  );
}
