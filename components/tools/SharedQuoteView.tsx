'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { QuoteDoc } from '@/components/portal/desk/quote/QuoteDoc';
import { docTitle, formatMoney, totalsOf } from '@/lib/portal/tools/quote';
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
    document.title = `${docTitle(quote)} ${quote.number}${from.business ? ` from ${from.business}` : ''}`;
  }, [opened]);

  if (opened.state === 'opening') return <main className={s.page} aria-busy="true" />;

  if (opened.state === 'broken') {
    return (
      <main className={s.page}>
        <div className={s.broken}>
          <h1>This quote didn’t open</h1>
          <p>The link may have been cut off when it was sent. Ask whoever sent it to send it again.</p>
        </div>
      </main>
    );
  }

  const { quote, from, column, phone } = opened.shared;
  const title = docTitle(quote);
  const who = from.owner || from.business || 'them';
  const total = formatMoney(totalsOf(quote).total);
  const yes = `YES, I’d like to book ${title.toLowerCase()} ${quote.number} (${total}).`;
  const yesHref = phone ? `sms:${phone}?&body=${encodeURIComponent(yes)}`
    : from.email ? `mailto:${encodeURIComponent(from.email)}?subject=${encodeURIComponent(`Yes to ${title.toLowerCase()} ${quote.number}`)}&body=${encodeURIComponent(yes)}` : null;

  return (
    <main className={s.page}>
      <p className={s.lede}>{from.business || from.owner ? `${from.business || from.owner} sent you a ${title.toLowerCase()}` : `You got a ${title.toLowerCase()}`}</p>
      <QuoteDoc quote={quote} from={from} column={column} />
      <div className={s.actions}>
        {yesHref ? (
          <a className={s.yes} href={yesHref}>Yes, book it</a>
        ) : (
          <p className={s.reply}>To book, reply YES to the message you got from {who}.</p>
        )}
        <button type="button" className={s.pdf} onClick={() => window.print()}>Save as PDF</button>
        {yesHref && <p className={s.small}>{phone ? `Opens a text to ${who} with your yes filled in.` : `Opens an email to ${who} with your yes filled in.`}</p>}
      </div>
      <p className={s.made}>Made with the free <Link href="/tools/quote">Quote maker</Link></p>
    </main>
  );
}
