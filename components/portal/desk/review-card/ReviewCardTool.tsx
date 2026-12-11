'use client';

// Review card: free for every signed-in owner. Paste the review link once, then print counter cards with a QR,
// download one as a PNG, or send the ask by text or email. Link parsing and wording live in lib/portal/tools/reviewCard.ts.
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@/components/portal/Icon';
import { Button, haptic, useToast } from '@/components/portal/ui';
import { customKind, kindByLabel, type Kind } from '@/lib/portal/kinds';
import { usePortal } from '@/lib/portal/store';
import { askMessage, parseReviewLink, qrModules, SITE_NAMES, type AskWords, type ReviewCard } from '@/lib/portal/tools/reviewCard';
import { shortBusiness, tradeOf } from '@/lib/portal/trades';
import type { PortalUser, Trade } from '@/lib/portal/types';
import { CardFace } from './CardFace';
import { cardPng } from './cardPng';
import s from './ReviewCard.module.css';

type Step = 'link' | 'card' | 'message';

// Same fallback as the reply helper: the trade the portal guessed stands in when they never picked a kind of work.
const TRADE_KIND: Record<Trade, string> = { groomer: 'Pet grooming', cleaner: 'House cleaning', landscaper: 'Landscaping', handyman: 'Handyman' };

function kindOf(user: PortalUser | null): Kind {
  if (user?.kind) return kindByLabel(user.kind) ?? customKind(user.kind);
  return kindByLabel(TRADE_KIND[tradeOf(user)]) ?? customKind('General');
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

// Global on purpose: only the printed sheet (portaled straight under <body>) should reach the paper.
const PRINT_CSS = `
@page { size: letter; margin: 0.4in; }
@media print {
  html, body { background: #fff !important; }
  body > *:not([data-review-sheet]) { display: none !important; }
  body > [data-review-sheet] { display: grid !important; }
}`;

export function ReviewCardTool() {
  const { state, update } = usePortal();
  const toast = useToast();
  const saved = state.freeTools?.reviewCard;
  const [step, setStep] = useState<Step>(saved ? 'card' : 'link');
  const [draft, setDraft] = useState(saved?.link ?? '');
  const [error, setError] = useState('');

  // On the sample desk the free tool still speaks as them, not as the made-up owner.
  const me = state.planRequest?.user ?? state.user;
  const kind = kindOf(me);
  const words: AskWords = {
    visit: kind.visit,
    person: kind.person,
    business: me?.business ? shortBusiness(me.business) : '',
    owner: me?.firstName ?? '',
  };
  const link = saved?.link ?? '';
  const qr = useMemo(() => (link ? qrModules(link) : null), [link]);

  const go = (next: Step) => {
    haptic();
    setStep(next);
    window.scrollTo({ top: 0 });
  };

  const save = () => {
    const result = parseReviewLink(draft);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const card: ReviewCard = { link: result.link, site: result.site, direct: result.direct, savedAt: new Date().toISOString() };
    update((st) => ({ ...st, freeTools: { ...st.freeTools, reviewCard: card } }));
    setDraft(result.link);
    go('card');
  };

  const download = async () => {
    if (!qr) return;
    const blob = await cardPng(words, link, qr);
    if (!blob) {
      toast('Couldn’t make the picture. Try Print instead.');
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const slug = words.business.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    a.download = slug ? `review-card-${slug}.png` : 'review-card.png';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('Card saved');
  };

  const back =
    step === 'message' ? (
      <button type="button" className="p-back" onClick={() => go('card')}><Icon name="arrowLeft" size={18} />Your card</button>
    ) : step === 'link' && saved ? (
      <button type="button" className="p-back" onClick={() => { setDraft(saved.link); setError(''); go('card'); }}>
        <Icon name="arrowLeft" size={18} />Your card
      </button>
    ) : (
      <Link href="/portal/desk" className="p-back" onClick={() => haptic()}><Icon name="arrowLeft" size={18} />Desk</Link>
    );

  return (
    <main className={`p-screen ${s.screen}`}>
      {back}

      {(step === 'link' || !saved) && (
        <LinkStep
          draft={draft}
          error={error}
          changing={!!saved}
          onChange={(v) => { setDraft(v); setError(''); }}
          onSave={save}
        />
      )}

      {step === 'card' && saved && qr && (
        <>
          <header className="p-page-header">
            <span className="p-eyebrow">Review card · Free</span>
            <h1 className="p-title">Your review card</h1>
            <p className="p-body-2">Set one by the register or leave one after each {words.visit}.</p>
          </header>

          <div className={s.preview}><CardFace words={words} link={link} qr={qr} /></div>

          {saved.site !== 'google' && (
            <p className={s.note}>This sends people to {SITE_NAMES[saved.site]}. Google reviews help most when people search for you, so use your Google link if you have one.</p>
          )}
          {saved.site === 'google' && !saved.direct && (
            <p className={s.note}>This opens your Google listing. The link from Get more reviews opens the review box right away, which gets more reviews.</p>
          )}

          <div className={s.actions}>
            <Button block icon="receipt" onClick={() => window.print()}>Print 4 cards</Button>
            <Button block variant="secondary" icon="arrowRight" className={s.downloadIcon} onClick={download}>Download PNG</Button>
            <Button block variant="secondary" icon="message" onClick={() => go('message')}>Send the ask by message</Button>
          </div>

          <p className={s.jackLine}>Jack asks happy {words.person}s for a review after every {words.visit}.</p>

          <div className={s.outs}>
            <Button variant="ghost" small icon="edit" onClick={() => { setDraft(saved.link); setError(''); go('link'); }}>Change link</Button>
          </div>

          {createPortal(
            <div className={s.sheet} data-review-sheet="" aria-hidden="true">
              <style>{PRINT_CSS}</style>
              {[0, 1, 2, 3].map((i) => <CardFace key={i} words={words} link={link} qr={qr} />)}
            </div>,
            document.body,
          )}
        </>
      )}

      {step === 'message' && saved && (
        <MessageStep
          words={words}
          link={link}
          onCopied={(ok) => toast(ok ? 'Copied' : 'Couldn’t copy. Press and hold the message to copy it.')}
        />
      )}
    </main>
  );
}

function LinkStep({ draft, error, changing, onChange, onSave }: {
  draft: string; error: string; changing: boolean; onChange: (v: string) => void; onSave: () => void;
}) {
  return (
    <>
      <header className="p-page-header">
        <span className="p-eyebrow">Review card · Free</span>
        <h1 className="p-title">{changing ? 'Change your review link' : 'Where should reviews go?'}</h1>
        <p className="p-body-2">Paste your Google review link and you’ll get a card with a QR code, ready to print.</p>
      </header>
      <form className={s.form} onSubmit={(e) => { e.preventDefault(); onSave(); }} noValidate>
        <input
          className="p-field"
          value={draft}
          placeholder="g.page/r/EXAMPLE/review"
          inputMode="url"
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          aria-label="Your review link"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'review-link-error' : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
        {error && <p id="review-link-error" className={s.error} role="alert">{error}</p>}
        <Button type="submit" block icon="check">Make my card</Button>
      </form>
      <div className={s.help}>
        <p className={s.helpTitle}>Where to find it</p>
        <ol className={s.helpSteps}>
          <li>Open your Google Business Profile.</li>
          <li>Tap <strong>Read reviews</strong>, then <strong>Get more reviews</strong>.</li>
          <li>Copy the link and paste it here.</li>
        </ol>
        <p className={s.helpMore}>A Place ID, or a Yelp, Facebook or Nextdoor review link works too.</p>
      </div>
    </>
  );
}

function MessageStep({ words, link, onCopied }: { words: AskWords; link: string; onCopied: (ok: boolean) => void }) {
  const ask = askMessage(words, link);
  const sms = `sms:?&body=${encodeURIComponent(ask.body)}`;
  const mail = `mailto:?subject=${encodeURIComponent(ask.subject)}&body=${encodeURIComponent(ask.body)}`;
  return (
    <>
      <header className="p-page-header">
        <span className="p-eyebrow">Review card · Free</span>
        <h1 className="p-title-m">Ask by message</h1>
        <p className="p-body-2">Send it the same day, while the {words.visit} is fresh.</p>
      </header>
      <div className={s.messageCard}>
        <p className={s.message}>{ask.body}</p>
      </div>
      <div className={s.actions}>
        <Button block icon="copy" onClick={async () => onCopied(await copyText(ask.body))}>Copy</Button>
        <div className={s.sendRow}>
          <a className="p-btn p-btn--secondary" href={sms} onClick={() => haptic()}><Icon name="message" size={19} />Text it</a>
          <a className="p-btn p-btn--secondary" href={mail} onClick={() => haptic()}><Icon name="mail" size={19} />Email it</a>
        </div>
      </div>
      <p className={s.jackLine}>Jack asks happy {words.person}s for a review after every {words.visit}.</p>
    </>
  );
}
