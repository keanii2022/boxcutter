'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { Icon } from '@/components/portal/Icon';
import { haptic, timeLabel } from '@/components/portal/ui';
import type { Review } from '@/lib/portal/types';
import { Stars } from './Stars';
import { SOURCE_LABEL } from './reviewsLogic';
import { useAutosize } from '../regulars/useAutosize';
import { useLang } from '@/lib/portal/lang';
import s from './reviews.module.css';

/** Time for the "Posted" stamp to land and the card to fold away before it leaves the list. */
const POST_MS = 820;
const FOLD_AFTER_MS = 420;

interface Props {
  review: Review;
  index: number;
  textSaved: boolean;
  /** False when the review's site isn't connected, so nothing can honestly be posted yet. */
  canPost: boolean;
  onPost: (body: string) => void;
  onSaveText: () => void;
}

export function ReplyCard({ review, index, textSaved, canPost, onPost, onSaveText }: Props) {
  const { tx } = useLang();
  const [body, setBody] = useState(review.reply?.body ?? '');
  const [posting, setPosting] = useState(false);
  const low = review.stars <= 3;
  const bodyRef = useAutosize(body);

  const cardRef = useRef<HTMLElement>(null);

  const post = () => {
    if (posting || !body.trim()) return;
    haptic(16);
    setPosting(true);
    // Pin the current height so the fold can animate to zero once the stamp lands.
    const el = cardRef.current;
    if (el) {
      el.style.height = `${el.offsetHeight}px`;
      setTimeout(() => el.classList.add(s.folding), FOLD_AFTER_MS);
    }
    setTimeout(() => onPost(body.trim()), POST_MS);
  };

  return (
    <article ref={cardRef} className={s.replyCard} data-posting={posting} data-low={low} style={{ '--i': index } as React.CSSProperties}>
      <div className={s.replyInner}>
        <header className={s.reviewHead}>
          <Stars value={review.stars} size={15} />
          <span className={s.reviewMeta}>{SOURCE_LABEL[review.source]} · {timeLabel(review.at)}</span>
        </header>
        <p className={s.reviewText}>{review.text}</p>
        <p className={s.reviewAuthor}>{review.author}</p>

        <div className={s.replyDraft}>
          <label className={s.replyLabel} htmlFor={`reply-${review.id}`}>
            {low
              ? tx('My reply, calm and owning it. Ready for your OK', 'Mi respuesta, con calma y dando la cara. Lista para tu OK')
              : tx('Your reply, ready for your OK', 'Tu respuesta, lista para tu OK')}
          </label>
          <textarea
            id={`reply-${review.id}`}
            ref={bodyRef}
            className={s.replyBubble}
            value={body}
            rows={2}
            onChange={(e) => setBody(e.target.value)}
            disabled={posting}
          />
          <span className={s.postedStamp} aria-hidden="true"><Icon name="check" size={15} stroke={2.4} />{tx('Posted', 'Publicada')}</span>
        </div>

        {canPost ? (
          <button type="button" className={s.postBtn} onClick={post} disabled={posting || !body.trim()}>
            <Icon name="send" size={18} />{tx('Post reply', 'Publicar respuesta')}
          </button>
        ) : (
          <Link href="/portal/connect" className={s.postBtn} onClick={() => haptic()}>
            <Icon name="plug" size={18} />{tx(`Connect ${SOURCE_LABEL[review.source]} to post`, `Conecta ${SOURCE_LABEL[review.source]} para publicar`)}
          </Link>
        )}

        {low && (
          <div className={s.directLine}>
            <p>{tx('I’d also text them directly. A private sorry lands better than a public one alone.', 'Yo también le escribiría directo. Una disculpa privada llega mejor que solo una pública.')}</p>
            <button type="button" className={s.directBtn} onClick={() => { haptic(); onSaveText(); }} disabled={textSaved}>
              <Icon name={textSaved ? 'check' : 'message'} size={16} />{textSaved ? tx('Text waiting in Needs you', 'Mensaje esperando en Te necesita') : tx('Draft that text', 'Escribir ese mensaje')}
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
