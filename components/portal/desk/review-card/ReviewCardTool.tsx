'use client';

// Review card: free for every signed-in owner. Paste the review link once, then print counter cards with a QR,
// download one as a PNG, or send the ask by text or email. Link parsing and wording live in lib/portal/tools/reviewCard.ts.
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@/components/portal/Icon';
import { Button, haptic, useToast } from '@/components/portal/ui';
import { kindOf } from '@/lib/portal/kinds';
import { useLang } from '@/lib/portal/lang';
import { personWord, visitWord } from '@/lib/portal/replies';
import { usePortal } from '@/lib/portal/store';
import {
  askMessage, CARD_LANGS, counterLine, langName, parseReviewLink, qrModules, SITE_NAMES,
  type AskWords, type CardLang, type ReviewCard,
} from '@/lib/portal/tools/reviewCard';
import { shortBusiness } from '@/lib/portal/trades';
import { CardFace } from './CardFace';
import { cardPng } from './cardPng';
import { cardPrintPdf } from './printPdf';
import s from './ReviewCard.module.css';
import { useDeskHref, useDeskLabel } from '@/components/portal/desk/DeskBase';

type Step = 'link' | 'card' | 'message';

// A plain Maps search: no accounts or partners to keep up, and on iPhone it opens in Maps.
const PRINT_SHOPS_URL = 'https://www.google.com/maps/search/?api=1&query=print+shop+near+me';

function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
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
  const deskHref = useDeskHref();
  const deskLabel = useDeskLabel();
  const { state, update } = usePortal();
  const toast = useToast();
  const { tx, lang: screenLang } = useLang();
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

  const lang: CardLang = saved?.lang ?? screenLang;
  const visit = tx(words.visit, visitWord(words.visit));
  const person = tx(words.person, personWord(kind.person));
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

  const [printOpen, setPrintOpen] = useState(false);
  const slug = words.business.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const downloading = useRef(false);
  const download = async () => {
    if (!qr || downloading.current) return;
    downloading.current = true;
    const blob = await cardPng(words, link, qr, lang).finally(() => { downloading.current = false; });
    if (!blob) {
      toast(tx('Couldn’t make the picture. Try Print instead.', 'No se pudo hacer la imagen. Mejor prueba Imprimir.'));
      return;
    }
    saveFile(blob, slug ? `review-card-${slug}.png` : 'review-card.png');
    toast(tx('Card saved', 'Tarjeta guardada'));
  };

  const downloadPdf = async () => {
    if (!qr || downloading.current) return;
    downloading.current = true;
    haptic();
    const blob = await cardPrintPdf(words, link, qr, lang).finally(() => { downloading.current = false; });
    if (!blob) {
      toast(tx('Couldn’t make the print file. Try Download PNG instead.', 'No se pudo hacer el archivo. Mejor prueba Descargar PNG.'));
      return;
    }
    saveFile(blob, slug ? `review-cards-print-${slug}.pdf` : 'review-cards-print.pdf');
    toast(tx('Print file saved', 'Archivo guardado'));
  };

  const back =
    step === 'message' ? (
      <button type="button" className="p-back" onClick={backToCard}><Icon name="arrowLeft" size={18} />{tx('Your card', 'Tu tarjeta')}</button>
    ) : step === 'link' && saved ? (
      <button type="button" className="p-back" onClick={() => { setDraft(saved.link); setError(''); backToCard(); }}>
        <Icon name="arrowLeft" size={18} />{tx('Your card', 'Tu tarjeta')}
      </button>
    ) : (
      <Link href={deskHref()} className="p-back" onClick={() => haptic()}><Icon name="arrowLeft" size={18} />{deskLabel}</Link>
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
            <span className="p-eyebrow">{tx('Review card · Free', 'Tarjeta de reseñas · Gratis')}</span>
            <h1 className="p-title">{tx('Your review card', 'Tu tarjeta de reseñas')}</h1>
            <p className="p-body-2">{tx(`Set one by the register or leave one after each ${visit}.`, `Pon una junto a la caja o deja una después de cada ${visit}.`)}</p>
          </header>

          <div className={s.langRow} role="radiogroup" aria-label={tx('Card language', 'Idioma de la tarjeta')}>
            {CARD_LANGS.map((l) => (
              <button key={l} type="button" role="radio" aria-checked={lang === l} className={s.langChip} onClick={() => setLang(l)}>
                {langName(l)}
              </button>
            ))}
          </div>

          <div className={s.preview}><CardFace words={words} link={link} qr={qr} lang={lang} /></div>

          <p className={s.testLine}>
            {tx('Scan it with your phone before you print, or', 'Escanéala con tu teléfono antes de imprimir, o')}{' '}
            <a href={link} target="_blank" rel="noopener noreferrer">{tx('open the link', 'abre el enlace')}</a>{' '}
            {tx('to check it lands on your reviews.', 'para revisar que llegue a tus reseñas.')}
          </p>

          {saved.site === 'other' && (
            <p className={s.note}>
              {tx(
                `This sends people to ${new URL(link).hostname}. Make sure that page is where your reviews live.`,
                `Esto manda a la gente a ${new URL(link).hostname}. Asegúrate de que ahí estén tus reseñas.`,
              )}
            </p>
          )}
          {saved.site === 'yelp' && (
            <p className={s.note}>
              {tx(
                'Heads up: Yelp asks businesses not to ask for reviews, and it can hide ones that look requested. Your Google link is the safer one to put on a card.',
                'Ojo: Yelp pide a los negocios no pedir reseñas, y puede esconder las que parecen pedidas. Tu enlace de Google es el más seguro para la tarjeta.',
              )}
            </p>
          )}
          {(saved.site === 'facebook' || saved.site === 'nextdoor') && (
            <p className={s.note}>
              {tx(
                `This sends people to ${SITE_NAMES[saved.site]}. Google reviews help most when people search for you, so use your Google link if you have one.`,
                `Esto manda a la gente a ${SITE_NAMES[saved.site]}. Las reseñas de Google ayudan más cuando te buscan, así que usa tu enlace de Google si tienes uno.`,
              )}
            </p>
          )}
          {saved.site === 'google' && !saved.direct && (
            <p className={s.note}>
              {tx(
                'This link opens Google, not your review box. Your profile’s own review link opens the box right away, which gets more reviews.',
                'Este enlace abre Google, no tu cuadro de reseñas. El enlace de reseñas de tu perfil abre el cuadro directo, y así llegan más reseñas.',
              )}
            </p>
          )}

          <div className={s.actions}>
            <Button block icon="receipt" onClick={() => window.print()}>{tx('Print 4 cards', 'Imprimir 4 tarjetas')}</Button>
            <Button block variant="secondary" icon="arrowRight" className={s.downloadIcon} onClick={download}>{tx('Download PNG', 'Descargar PNG')}</Button>
            <Button block variant="secondary" icon="message" onClick={() => go('message')}>{tx('Send the ask by message', 'Pedirla por mensaje')}</Button>
          </div>

          <div className={s.outs}>
            <Button variant="ghost" small icon="receipt" aria-expanded={printOpen} onClick={() => { haptic(); setPrintOpen((o) => !o); }}>
              {tx('Get these printed', 'Mandarlas a imprimir')}
            </Button>
          </div>
          {printOpen && (
            <div className={s.printShop}>
              <p className={s.helpTitle}>{tx('At a print shop', 'En una imprenta')}</p>
              <p className={s.printShopLine}>
                {tx(
                  'Bring this file on your phone or a USB stick and say “print these on cardstock and cut them.” Eight business-size cards per sheet, with the cut marks already on it.',
                  'Lleva este archivo en tu teléfono o una memoria USB y di “imprímanlas en cartulina y córtenlas.” Son ocho tarjetas tamaño de presentación por hoja, con las marcas de corte ya puestas.',
                )}
              </p>
              <div className={s.actions}>
                <Button block variant="secondary" icon="arrowRight" className={s.downloadIcon} onClick={downloadPdf}>
                  {tx('Download print file (PDF)', 'Descargar archivo (PDF)')}
                </Button>
                <a className="p-btn p-btn--secondary" href={PRINT_SHOPS_URL} target="_blank" rel="noopener noreferrer" onClick={() => haptic()}>
                  <Icon name="arrowRight" size={19} />{tx('Find a print shop near me', 'Buscar una imprenta cerca')}
                </a>
              </div>
            </div>
          )}

          <p className={s.jackLine}>{jackLine(tx, visit, person)}</p>

          <div className={s.rules}>
            <p className={s.helpTitle}>{tx('Rules that keep your reviews safe', 'Reglas para cuidar tus reseñas')}</p>
            <ul>
              <li>{tx(`Ask every ${person}, not just the happy ones.`, `Pídesela a cada ${person}, no solo a los contentos.`)}</li>
              <li>{tx('No discounts, gifts or freebies for a review.', 'Nada de descuentos, regalos ni cosas gratis a cambio de una reseña.')}</li>
              <li>{tx('No reviews from family or anyone who works for you.', 'Nada de reseñas de familiares ni de quien trabaje contigo.')}</li>
            </ul>
          </div>

          <div className={s.outs}>
            <Button variant="ghost" small icon="edit" onClick={() => { setDraft(saved.link); setError(''); go('link'); }}>{tx('Change link', 'Cambiar enlace')}</Button>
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
          visit={visit}
          person={person}
          link={link}
          site={saved.site}
          lang={lang}
          onCopied={(ok) => toast(ok ? tx('Copied', 'Copiado') : tx('Couldn’t copy. Press and hold the message to copy it.', 'No se pudo copiar. Mantén presionado el mensaje para copiarlo.'))}
        />
      )}
    </main>
  );
}

const jackLine = (tx: (en: string, es: string) => string, visit: string, person: string) => tx(
  `Jack sends this the same day after every ${visit}, so no ${person} slips by.`,
  `Jack lo manda el mismo día después de cada ${visit}, para que ningún ${person} se quede sin su mensaje.`,
);

function LinkStep({ draft, error, changing, onChange, onSave }: {
  draft: string; error: string; changing: boolean; onChange: (v: string) => void; onSave: () => void;
}) {
  const { tx } = useLang();
  return (
    <>
      <header className="p-page-header">
        <span className="p-eyebrow">{tx('Review card · Free', 'Tarjeta de reseñas · Gratis')}</span>
        <h1 className="p-title">{changing ? tx('Change your review link', 'Cambia tu enlace de reseñas') : tx('Where should reviews go?', '¿A dónde deben ir las reseñas?')}</h1>
        <p className="p-body-2">{tx('Paste your Google review link and you’ll get a card with a QR code, ready to print.', 'Pega tu enlace de reseñas de Google y te sale una tarjeta con código QR, lista para imprimir.')}</p>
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
          aria-label={tx('Your review link', 'Tu enlace de reseñas')}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'review-link-error' : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
        {error && <p id="review-link-error" className={s.error} role="alert">{error}</p>}
        <Button type="submit" block icon="check">{tx('Make my card', 'Hacer mi tarjeta')}</Button>
      </form>
      <div className={s.help}>
        <p className={s.helpTitle}>{tx('Where to find it', 'Dónde encontrarlo')}</p>
        <ol className={s.helpSteps}>
          <li>{tx('Open your Google Business Profile (a computer works best).', 'Abre tu Perfil de Negocio de Google (mejor en una computadora).')}</li>
          <li>
            {tx('Tap', 'Toca')} <strong>{tx('Read reviews', 'Leer opiniones')}</strong>, {tx('then', 'luego')}{' '}
            <strong>{tx('Get more reviews', 'Obtener más opiniones')}</strong>.
          </li>
          <li>{tx('Copy the link and paste it here.', 'Copia el enlace y pégalo aquí.')}</li>
        </ol>
        <p className={s.helpMore}>{tx('Any link Google gives you works, and so does a Place ID or a Facebook or Nextdoor review link.', 'Sirve cualquier enlace que te dé Google, igual que un Place ID o un enlace de reseñas de Facebook o Nextdoor.')}</p>
      </div>
    </>
  );
}

function MessageStep({ words, visit, person, link, site, lang, onCopied }: {
  words: AskWords; visit: string; person: string; link: string; site: ReviewCard['site']; lang: CardLang; onCopied: (ok: boolean) => void;
}) {
  const { tx } = useLang();
  const ask = askMessage(words, link, lang);
  const sms = `sms:?&body=${encodeURIComponent(ask.body)}`;
  const mail = `mailto:?subject=${encodeURIComponent(ask.subject)}&body=${encodeURIComponent(ask.body)}`;
  return (
    <>
      <header className="p-page-header">
        <span className="p-eyebrow">{tx('Review card · Free', 'Tarjeta de reseñas · Gratis')}</span>
        <h1 className="p-title-m">{tx('Ask by message', 'Pídela por mensaje')}</h1>
        <p className="p-body-2">{tx(`Send it the same day, while the ${visit} is fresh.`, `Mándalo el mismo día, mientras lo recuerdan bien.`)}</p>
      </header>
      <div className={s.messageCard}>
        <p className={s.message}>{ask.body}</p>
      </div>
      <div className={s.actions}>
        <Button block icon="copy" onClick={async () => onCopied(await copyText(ask.body))}>{tx('Copy', 'Copiar')}</Button>
        <div className={s.sendRow}>
          <a className="p-btn p-btn--secondary" href={sms} onClick={() => haptic()}><Icon name="message" size={19} />{tx('Text it', 'Por mensaje')}</a>
          <a className="p-btn p-btn--secondary" href={mail} onClick={() => haptic()}><Icon name="mail" size={19} />{tx('Email it', 'Por correo')}</a>
        </div>
      </div>
      <div className={s.counter}>
        <p className={s.helpTitle}>{tx('Handing over a card? Say', '¿Vas a dar una tarjeta? Di')}</p>
        <p className={s.counterLine}>“{counterLine(words, site, lang)}”</p>
      </div>
      <p className={s.jackLine}>{jackLine(tx, visit, person)}</p>
    </>
  );
}
