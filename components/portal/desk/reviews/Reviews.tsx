'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Icon } from '@/components/portal/Icon';
import { haptic, timeLabel, useToast } from '@/components/portal/ui';
import { newId, nowIso, usePortal } from '@/lib/portal/store';
import type { Review } from '@/lib/portal/types';
import { CountUp } from '../regulars/CountUp';
import { firstName } from '../regulars/regularsLogic';
import { AskDeck } from './AskDeck';
import { ReplyCard } from './ReplyCard';
import { Stars } from './Stars';
import { SOURCE_LABEL, askQueue, averageRating, customerFor, directText, newThisMonth, type AskItem } from './reviewsLogic';
import { both, useLang } from '@/lib/portal/lang';
import s from './reviews.module.css';

const textDraftId = (review: Review) => `rev-text-${review.id}`;

export function Reviews() {
  const { state, update } = usePortal();
  const toast = useToast();
  const { tx, locale } = useLang();
  const oneDecimal = (n: number) => n.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  // Review asks have no "skipped" status yet, so skips only last for this visit.
  const [skipped, setSkipped] = useState<string[]>([]);
  const [showAll, setShowAll] = useState(false);

  const { reviews, reviewAsks } = state.desk;
  const avg = averageRating(reviews);
  const rounded = Math.round(avg * 10) / 10;
  const month = newThisMonth(reviews);
  const queue = askQueue(state).filter((item) => !skipped.includes(item.key));
  const waiting = reviews.filter((r) => r.reply?.status === 'waiting').sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const replied = reviews.filter((r) => r.reply?.status !== 'waiting').sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const asksOut = reviewAsks.filter((a) => a.status === 'sent').length;
  const asksReviewed = reviewAsks.filter((a) => a.status === 'reviewed').length;
  const googleOn = state.connections.some((c) => c.account === 'google-business' && c.status === 'connected');
  const sender = state.user?.firstName || 'Sam';
  const business = state.user?.business || 'Bright Paws';

  const removeActivity = (id: string) => update((st) => ({ ...st, activity: st.activity.filter((a) => a.id !== id) }));

  const sendAsk = (item: AskItem) => {
    const id = item.askId ?? newId();
    const activityId = newId();
    const at = nowIso();
    update((st) => ({
      ...st,
      desk: {
        ...st.desk,
        reviewAsks: item.askId
          ? st.desk.reviewAsks.map((a) => (a.id === id ? { ...a, status: 'sent', at } : a))
          : [{ id, customerName: item.name, at, status: 'sent' }, ...st.desk.reviewAsks],
      },
      activity: [{ id: activityId, at, kind: 'sent', text: both(`Review ask sent to ${item.name}.`, `Le pediste una reseña a ${item.name}.`) }, ...st.activity],
    }));
    toast(tx(`Ask sent to ${firstName(item.name)}.`, `Pedido enviado a ${firstName(item.name)}.`), {
      label: tx('Undo', 'Deshacer'),
      run: () => update((st) => ({
        ...st,
        desk: {
          ...st.desk,
          reviewAsks: item.askId
            ? st.desk.reviewAsks.map((a) => (a.id === id ? { ...a, status: 'waiting' } : a))
            : st.desk.reviewAsks.filter((a) => a.id !== id),
        },
        activity: st.activity.filter((a) => a.id !== activityId),
      })),
    });
  };

  const skipAsk = (item: AskItem) => {
    setSkipped((keys) => [...keys, item.key]);
    toast(tx(`Skipped ${firstName(item.name)}.`, `Saltaste a ${firstName(item.name)}.`), { label: tx('Undo', 'Deshacer'), run: () => setSkipped((keys) => keys.filter((k) => k !== item.key)) });
  };

  const postReply = (review: Review, body: string) => {
    const before = review.reply;
    const activityId = newId();
    const setReply = (reply: Review['reply']) => update((st) => ({
      ...st,
      desk: { ...st.desk, reviews: st.desk.reviews.map((r) => (r.id === review.id ? { ...r, reply } : r)) },
    }));
    setReply({ body, status: 'sent' });
    update((st) => ({
      ...st,
      activity: [{
        id: activityId, at: nowIso(), kind: 'replied',
        text: both(`Reply posted to ${review.author}’s ${SOURCE_LABEL[review.source]} review.`, `Respuesta publicada a la reseña de ${review.author} en ${SOURCE_LABEL[review.source]}.`),
      }, ...st.activity],
    }));
    toast(tx(`Reply posted on ${SOURCE_LABEL[review.source]}.`, `Respuesta publicada en ${SOURCE_LABEL[review.source]}.`), {
      label: tx('Undo', 'Deshacer'),
      run: () => { setReply(before && { ...before, body, status: 'waiting' }); removeActivity(activityId); },
    });
  };

  const saveDirectText = (review: Review) => {
    const customer = customerFor(review);
    const id = textDraftId(review);
    update((st) => ({
      ...st,
      drafts: [{
        id, kind: 'text', channel: 'iphone-texts', to: customer?.name ?? review.author, createdAt: nowIso(), status: 'waiting',
        body: directText(review, sender, business),
        why: tx(
          `${review.author.split(' ')[0]} left a ${review.stars}-star review. A direct sorry lands better than a public reply alone.`,
          `${review.author.split(' ')[0]} dejó una reseña de ${review.stars} estrellas. Una disculpa directa llega mejor que solo una respuesta pública.`,
        ),
      }, ...st.drafts],
    }));
    toast(tx('Text is in Needs you for your OK.', 'El mensaje está en Te necesita, esperando tu OK.'), { label: tx('Undo', 'Deshacer'), run: () => update((st) => ({ ...st, drafts: st.drafts.filter((d) => d.id !== id) })) });
  };

  return (
    <main className={`p-screen ${s.screen}`}>
      <Link href="/portal/desk" className="p-back" onClick={() => haptic()}>
        <Icon name="arrowLeft" size={18} />{tx('Desk', 'Escritorio')}
      </Link>

      <header className="p-page-header">
        <span className="p-eyebrow">{tx('Reviews', 'Reseñas')}</span>
        <h1 className="p-title">{tx('Your rating', 'Tu calificación')}</h1>
      </header>

      <section className={s.hero} aria-label={tx(`Rated ${rounded.toFixed(1)} out of 5 from ${reviews.length} reviews`, `Calificación de ${oneDecimal(rounded)} de 5 con ${reviews.length} reseñas`)}>
        <CountUp className={s.bigNum} value={rounded} format={oneDecimal} ms={1100} />
        <div className={s.heroSide}>
          <Stars value={avg} size={26} animate label={tx(`${rounded.toFixed(1)} out of 5 stars`, `${oneDecimal(rounded)} de 5 estrellas`)} />
          <p className={s.heroCount}>
            {tx(`${reviews.length} review${reviews.length === 1 ? '' : 's'}`, `${reviews.length} ${reviews.length === 1 ? 'reseña' : 'reseñas'}`)}
            {month > 0 && <span className={s.trend}><Icon name="trendUp" size={14} />{tx(`${month} this month`, `${month} este mes`)}</span>}
          </p>
        </div>
      </section>

      {!googleOn && (
        <p className={s.connectLine}>
          <Icon name="map" size={16} />
          <span>
            {tx('Connect your Google listing so I can post replies there. ', 'Conecta tu ficha de Google para que pueda publicar respuestas ahí. ')}
            <Link href="/portal/connect" onClick={() => haptic()}>{tx('Connect', 'Conectar')}</Link>
          </span>
        </p>
      )}

      <section className={s.block} aria-label={tx('Ask for reviews', 'Pedir reseñas')}>
        <div className={s.blockHead}>
          <h2 className={s.blockTitle}>{tx('Ask for reviews', 'Pedir reseñas')}</h2>
          <span className={s.blockHint}>{queue.length ? tx(`${queue.length} to ask`, `${queue.length} por pedir`) : tx(`${asksOut} sent`, asksOut === 1 ? '1 enviado' : `${asksOut} enviados`)}</span>
        </div>
        {queue.length > 0 ? (
          <AskDeck items={queue} onSend={sendAsk} onSkip={skipAsk} />
        ) : (
          <div className={s.done}>
            <span className={s.doneMark}><Icon name="check" size={24} /></span>
            <p className={s.doneTitle}>{reviews.length || asksOut ? tx('Everyone happy has been asked', 'Ya le pedí a todos los clientes contentos') : tx('No one to ask yet', 'Todavía no hay a quién pedirle')}</p>
            <p>
              {!reviews.length && !asksOut
                ? tx('After your next jobs I’ll line up the happy customers to ask.', 'Después de tus próximos trabajos te preparo a los clientes contentos para pedirles.')
                : tx(
                  `${asksOut} ask${asksOut === 1 ? '' : 's'} out${asksReviewed ? `, ${asksReviewed} already turned into a review` : ''}. I’ll line up more after your next jobs.`,
                  `${asksOut} ${asksOut === 1 ? 'pedido enviado' : 'pedidos enviados'}${asksReviewed ? `, ${asksReviewed} ya ${asksReviewed === 1 ? 'se convirtió' : 'se convirtieron'} en reseña` : ''}. Preparo más después de tus próximos trabajos.`,
                )}
            </p>
          </div>
        )}
      </section>

      <section className={s.block} aria-label={tx('Reply to reviews', 'Responder reseñas')}>
        <div className={s.blockHead}>
          <h2 className={s.blockTitle}>{tx('Reply to reviews', 'Responder reseñas')}</h2>
          <span className={s.blockHint}>{waiting.length
            ? tx(`${waiting.length} need your OK`, waiting.length === 1 ? '1 espera tu OK' : `${waiting.length} esperan tu OK`)
            : reviews.length ? tx('All replied', 'Todas respondidas') : tx('None yet', 'Ninguna todavía')}</span>
        </div>
        {waiting.length > 0 ? (
          <div className={s.replies}>
            {waiting.map((review, i) => (
              <ReplyCard
                key={review.id}
                review={review}
                index={i}
                textSaved={state.drafts.some((d) => d.id === textDraftId(review))}
                canPost={state.connections.some((c) => c.account === review.source && c.status === 'connected')}
                onPost={(body) => postReply(review, body)}
                onSaveText={() => saveDirectText(review)}
              />
            ))}
          </div>
        ) : (
          <p className={s.calm}>{tx('Every review has a reply. I’ll draft one as soon as a new one comes in.', 'Todas las reseñas tienen respuesta. Escribo una en cuanto llegue otra.')}</p>
        )}

        {replied.length > 0 && (
          <>
            <button type="button" className={s.allBtn} aria-expanded={showAll} onClick={() => { haptic(); setShowAll((v) => !v); }}>
              {showAll
                ? tx('Hide replied reviews', 'Ocultar reseñas respondidas')
                : tx(`See ${replied.length} replied review${replied.length === 1 ? '' : 's'}`, replied.length === 1 ? 'Ver 1 reseña respondida' : `Ver ${replied.length} reseñas respondidas`)}
              <Icon name="chevronDown" size={16} />
            </button>
            {showAll && (
              <ul className={s.repliedList}>
                {replied.map((r) => (
                  <li key={r.id} className={s.repliedRow}>
                    <div className={s.reviewHead}>
                      <Stars value={r.stars} size={13} />
                      <span className={s.reviewMeta}>{r.author} · {SOURCE_LABEL[r.source]} · {timeLabel(r.at)}</span>
                    </div>
                    <p className={s.repliedText}>{r.text}</p>
                    {r.reply && <p className={s.repliedReply}>{r.reply.body}</p>}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>
    </main>
  );
}

