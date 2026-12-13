'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { QuoteDoc } from '@/components/portal/desk/quote/QuoteDoc';
import { getLang } from '@/lib/portal/lang';
import { docTitle, formatMoney, quoteLang, totalsOf } from '@/lib/portal/tools/quote';
import { openQuoteLink, type SharedQuote } from '@/lib/portal/tools/quoteLink';
import s from './SharedQuoteView.module.css';

type Opened = { state: 'opening' } | { state: 'broken' } | { state: 'ready'; shared: SharedQuote };

export function SharedQuoteView() {
  const [opened, setOpened] = useState<Opened>({ state: 'opening' });

  useEffect(() => {
    const read = () => openQuoteLink(window.location.hash).then((shared) => setOpened(shared ? { state: 'ready', shared } : { state: 'broken' }));
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);

  useEffect(() => {
    if (opened.state !== 'ready') return;
    const { quote, from } = opened.shared;
    const of = from.business ? (quoteLang(quote) === 'es' ? ` de ${from.business}` : ` from ${from.business}`) : '';
    document.title = `${docTitle(quote)} ${quote.number}${of}`;
  }, [opened]);

  if (opened.state === 'opening') return <main className={s.page} aria-busy="true" />;

  if (opened.state === 'broken') {
    // No quote to take the language from, so the visitor's own language.
    const es = getLang() === 'es';
    return (
      <main className={s.page}>
        <div className={s.broken}>
          <h1>{es ? 'Esta cotización no abrió' : 'This quote didn’t open'}</h1>
          <p>{es
            ? 'Puede que el enlace se haya cortado al mandarlo. Pídele a quien te lo mandó que lo vuelva a mandar.'
            : 'The link may have been cut off when it was sent. Ask whoever sent it to send it again.'}</p>
        </div>
      </main>
    );
  }

  const { quote, from, column, phone, look } = opened.shared;
  const lang = quoteLang(quote);
  const say = (en: string, es: string) => (lang === 'es' ? es : en);
  const title = docTitle(quote, lang).toLowerCase();
  const sender = from.business || from.owner;
  const who = sender || say('them', 'esa persona');
  const total = formatMoney(totalsOf(quote).total);
  // Both words for "a": cotización is feminine, presupuesto masculine.
  const article = quote.docType === 'estimate' ? 'un' : 'una';
  const yes = say(`YES, I’d like to book ${title} ${quote.number} (${total}).`, `SÍ, quiero agendar la ${title} ${quote.number} (${total}).`);
  const yesSubject = say(`Yes to ${title} ${quote.number}`, `Sí a ${quote.docType === 'estimate' ? 'el' : 'la'} ${title} ${quote.number}`);
  const yesHref = phone ? `sms:${phone}?&body=${encodeURIComponent(yes)}`
    : from.email ? `mailto:${encodeURIComponent(from.email)}?subject=${encodeURIComponent(yesSubject)}&body=${encodeURIComponent(yes)}` : null;

  return (
    <main className={s.page}>
      <p className={s.lede}>
        {sender
          ? say(`${sender} sent you ${/^[aeiou]/i.test(title) ? 'an' : 'a'} ${title}`, `${sender} te mandó ${article} ${title}`)
          : say(`You got ${/^[aeiou]/i.test(title) ? 'an' : 'a'} ${title}`, `Te llegó ${article} ${title}`)}
      </p>
      <QuoteDoc quote={quote} from={from} column={column} look={look} />
      <div className={s.actions}>
        {yesHref ? (
          <a className={s.yes} href={yesHref}>{say('Yes, book it', 'Sí, agendar')}</a>
        ) : (
          <p className={s.reply}>{say(`To book, reply YES to the message you got from ${who}.`, `Para agendar, responde SÍ al mensaje que te mandó ${who}.`)}</p>
        )}
        <button type="button" className={s.pdf} onClick={() => window.print()}>{say('Save as PDF', 'Guardar como PDF')}</button>
        {yesHref && (
          <p className={s.small}>
            {phone
              ? say(`Opens a text to ${who} with your yes filled in.`, `Abre un mensaje para ${who} con tu sí ya escrito.`)
              : say(`Opens an email to ${who} with your yes filled in.`, `Abre un correo para ${who} con tu sí ya escrito.`)}
          </p>
        )}
      </div>
      <p className={s.made}>{say('Made with the free', 'Hecha con el')} <Link href="/tools/quote">{say('Quote maker', 'Cotizador gratis')}</Link></p>
    </main>
  );
}
