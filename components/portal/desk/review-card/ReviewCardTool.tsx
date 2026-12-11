'use client';

// Review card: free for every signed-in owner. Paste the review link once, then print counter cards with a QR,
// download one as a PNG, or send the ask by text or email. Link parsing and wording live in lib/portal/tools/reviewCard.ts.
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@/components/portal/Icon';
import { Button, haptic, useToast } from '@/components/portal/ui';
import { kindOf } from '@/lib/portal/kinds';
import { usePortal } from '@/lib/portal/store';
import {
  askMessage, counterLine, LANG_NAMES, parseReviewLink, qrModules, SITE_NAMES,
  type AskWords, type CardLang, type ReviewCard,
} from '@/lib/portal/tools/reviewCard';
import { shortBusiness } from '@/lib/portal/trades';
import { CardFace } from './CardFace';
import { cardPng } from './cardPng';
import s from './ReviewCard.module.css';
import { useDeskHref } from '@/components/portal/desk/DeskBase';

type Step = 'link' | 'card' | 'message';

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
  const deskHref = useDeskHref();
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

  // The step lives in the URL so the phone's back gesture steps back inside the tool instead of leaving it.
  useEffect(() => {
    const sync = () => {
      const wanted = new URLSearchParams(window.location.search).get('step');
      setStep(wanted === 'message' || wanted === 'link' ? wanted : 'card');
    };
    if (saved) sync();
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read the URL once on open; popstate covers the rest
  }, []);

  const go = (next: Step) => {
    haptic();
    setStep(next);
    window.history.pushState(null, '', next === 'card' ? window.location.pathname : `?step=${next}`);
    window.scrollTo({ top: 0 });
  };

  // Back to the card the way the phone would: pop our own history entry instead of stacking a new one.
  const backToCard = () => {
    haptic();
    if (new URLSearchParams(window.location.search).get('step')) window.history.back();
    else setStep('card');
  };

  const lang: CardLang = saved?.lang ?? 'en';
  const setLang = (next: CardLang) => {
    haptic();
    update((st) => (st.freeTools?.reviewCard
      ? { ...st, freeTools: { ...st.freeTools, reviewCard: { ...st.freeTools.reviewCard, lang: next } } }
      : st));
  };

  const save = () => {
    const result = parseReviewLink(draft);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const card: ReviewCard = { link: result.link, site: result.site, direct: result.direct, savedAt: new Date().toISOString(), lang };
    update((st) => ({ ...st, freeTools: { ...st.freeTools, reviewCard: card } }));
    setDraft(result.link);
    if (step === 'link' && new URLSearchParams(window.location.search).get('step')) window.history.back();
    setStep('card');
    window.scrollTo({ top: 0 });
  };

  const downloading = useRef(false);
  const download = async () => {
    if (!qr || downloading.current) return;
    downloading.current = true;
    const blob = await cardPng(words, link, qr, lang).finally(() => { downloading.current = false; });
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
      <button type="button" className="p-back" onClick={backToCard}><Icon name="arrowLeft" size={18} />Your card</button>
    ) : step === 'link' && saved ? (
      <button type="button" className="p-back" onClick={() => { setDraft(saved.link); setError(''); backToCard(); }}>
        <Icon name="arrowLeft" size={18} />Your card
      </button>
    ) : (
      <Link href={deskHref()} className="p-back" onClick={() => haptic()}><Icon name="arrowLeft" size={18} />Desk</Link>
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

          <div className={s.langRow} role="radiogroup" aria-label="Card language">
            {(Object.keys(LANG_NAMES) as CardLang[]).map((l) => (
              <button key={l} type="button" role="radio" aria-checked={lang === l} className={s.langChip} onClick={() => setLang(l)}>
                {LANG_NAMES[l]}
              </button>
            ))}
          </div>

          <div className={s.preview}><CardFace words={words} link={link} qr={qr} lang={lang} /></div>

          <p className={s.testLine}>
            Scan it with your phone before you print, or <a href={link} target="_blank" rel="noopener noreferrer">open the link</a> to check it lands on your reviews.
          </p>

          {saved.site === 'other' && (
            <p className={s.note}>This sends people to {new URL(link).hostname}. Make sure that page is where your reviews live.</p>
          )}
          {saved.site === 'yelp' && (
            <p className={s.note}>Heads up: Yelp asks businesses not to ask for reviews, and it can hide ones that look requested. Your Google link is the safer one to put on a card.</p>
          )}
          {(saved.site === 'facebook' || saved.site === 'nextdoor') && (
            <p className={s.note}>This sends people to {SITE_NAMES[saved.site]}. Google reviews help most when people search for you, so use your Google link if you have one.</p>
          )}
          {saved.site === 'google' && !saved.direct && (
            <p className={s.note}>This link opens Google, not your review box. Your profile’s own review link opens the box right away, which gets more reviews.</p>
          )}

          <div className={s.actions}>
            <Button block icon="receipt" onClick={() => window.print()}>Print 4 cards</Button>
            <Button block variant="secondary" icon="arrowRight" className={s.downloadIcon} onClick={download}>Download PNG</Button>
            <Button block variant="secondary" icon="message" onClick={() => go('message')}>Send the ask by message</Button>
          </div>

          <p className={s.jackLine}>Jack sends this the same day after every {words.visit}, so no {words.person} slips by.</p>

          <div className={s.rules}>
            <p className={s.helpTitle}>Rules that keep your reviews safe</p>
            <ul>
              <li>Ask every {words.person}, not just the happy ones.</li>
              <li>No discounts, gifts or freebies for a review.</li>
              <li>No reviews from family or anyone who works for you.</li>
            </ul>
          </div>

          <div className={s.outs}>
            <Button variant="ghost" small icon="edit" onClick={() => { setDraft(saved.link); setError(''); go('link'); }}>Change link</Button>
          </div>

          {createPortal(
            <div className={s.sheet} data-review-sheet="" aria-hidden="true">
              <style>{PRINT_CSS}</style>
              {[0, 1, 2, 3].map((i) => <CardFace key={i} words={words} link={link} qr={qr} lang={lang} />)}
            </div>,
            document.body,
          )}
        </>
      )}

      {step === 'message' && saved && (
        <MessageStep
          words={words}
          link={link}
          site={saved.site}
          lang={lang}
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
          <li>Open your Google Business Profile (a computer works best).</li>
          <li>Tap <strong>Read reviews</strong>, then <strong>Get more reviews</strong>.</li>
          <li>Copy the link and paste it here.</li>
        </ol>
        <p className={s.helpMore}>Any link Google gives you works, and so does a Place ID or a Facebook or Nextdoor review link.</p>
      </div>
    </>
  );
}

function MessageStep({ words, link, site, lang, onCopied }: {
  words: AskWords; link: string; site: ReviewCard['site']; lang: CardLang; onCopied: (ok: boolean) => void;
}) {
  const ask = askMessage(words, link, lang);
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
      <div className={s.counter}>
        <p className={s.helpTitle}>Handing over a card? Say</p>
        <p className={s.counterLine}>“{counterLine(words, site, lang)}”</p>
      </div>
      <p className={s.jackLine}>Jack sends this the same day after every {words.visit}, so no {words.person} slips by.</p>
    </>
  );
}
