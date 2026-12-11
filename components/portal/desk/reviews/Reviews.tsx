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
import s from './reviews.module.css';

const oneDecimal = (n: number) => n.toFixed(1);
const textDraftId = (review: Review) => `rev-text-${review.id}`;

export function Reviews() {
  const { state, update } = usePortal();
  const toast = useToast();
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
      activity: [{ id: activityId, at, kind: 'sent', text: `Review ask sent to ${item.name}.` }, ...st.activity],
    }));
    toast(`Ask sent to ${firstName(item.name)}.`, {
      label: 'Undo',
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
    toast(`Skipped ${firstName(item.name)}.`, { label: 'Undo', run: () => setSkipped((keys) => keys.filter((k) => k !== item.key)) });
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
      activity: [{ id: activityId, at: nowIso(), kind: 'replied', text: `Reply posted to ${review.author}’s ${SOURCE_LABEL[review.source]} review.` }, ...st.activity],
    }));
    toast(`Reply posted on ${SOURCE_LABEL[review.source]}.`, {
      label: 'Undo',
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
        why: `${review.author.split(' ')[0]} left a ${review.stars}-star review. A direct sorry lands better than a public reply alone.`,
      }, ...st.drafts],
    }));
    toast('Text is in Needs you for your OK.', { label: 'Undo', run: () => update((st) => ({ ...st, drafts: st.drafts.filter((d) => d.id !== id) })) });
  };

  return (
    <main className={`p-screen ${s.screen}`}>
      <Link href="/portal/desk" className="p-back" onClick={() => haptic()}>
        <Icon name="arrowLeft" size={18} />Desk
      </Link>

      <header className="p-page-header">
        <span className="p-eyebrow">Reviews</span>
        <h1 className="p-title">Your rating</h1>
      </header>

      <section className={s.hero} aria-label={`Rated ${rounded.toFixed(1)} out of 5 from ${reviews.length} reviews`}>
        <CountUp className={s.bigNum} value={rounded} format={oneDecimal} ms={1100} />
        <div className={s.heroSide}>
          <Stars value={avg} size={26} animate label={`${rounded.toFixed(1)} out of 5 stars`} />
          <p className={s.heroCount}>
            {reviews.length} review{reviews.length === 1 ? '' : 's'}
            {month > 0 && <span className={s.trend}><Icon name="trendUp" size={14} />{month} this month</span>}
          </p>
        </div>
      </section>

      {!googleOn && (
        <p className={s.connectLine}>
          <Icon name="map" size={16} />
          <span>Connect your Google listing so I can post replies there. <Link href="/portal/connect" onClick={() => haptic()}>Connect</Link></span>
        </p>
      )}

      <section className={s.block} aria-label="Ask for reviews">
        <div className={s.blockHead}>
          <h2 className={s.blockTitle}>Ask for reviews</h2>
          <span className={s.blockHint}>{queue.length ? `${queue.length} to ask` : `${asksOut} sent`}</span>
        </div>
        {queue.length > 0 ? (
          <AskDeck items={queue} onSend={sendAsk} onSkip={skipAsk} />
        ) : (
          <div className={s.done}>
            <span className={s.doneMark}><Icon name="check" size={24} /></span>
            <p className={s.doneTitle}>{reviews.length || asksOut ? 'Everyone happy has been asked' : 'No one to ask yet'}</p>
            <p>{!reviews.length && !asksOut ? 'After your next jobs I’ll line up the happy customers to ask.' : <>{asksOut} ask{asksOut === 1 ? '' : 's'} out{asksReviewed ? `, ${asksReviewed} already turned into a review` : ''}. I’ll line up more after your next jobs.</>}</p>
          </div>
        )}
      </section>

      <section className={s.block} aria-label="Reply to reviews">
        <div className={s.blockHead}>
          <h2 className={s.blockTitle}>Reply to reviews</h2>
          <span className={s.blockHint}>{waiting.length ? `${waiting.length} need your OK` : reviews.length ? 'All replied' : 'None yet'}</span>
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
          <p className={s.calm}>Every review has a reply. I’ll draft one as soon as a new one comes in.</p>
        )}

        {replied.length > 0 && (
          <>
            <button type="button" className={s.allBtn} aria-expanded={showAll} onClick={() => { haptic(); setShowAll((v) => !v); }}>
              {showAll ? 'Hide replied reviews' : `See ${replied.length} replied review${replied.length === 1 ? '' : 's'}`}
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

