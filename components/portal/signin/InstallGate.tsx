'use client';

import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Icon } from '../Icon';
import { Button, haptic, useToast } from '../ui';
import { forgetInstallEvent, savedInstallEvent, type InstallPromptEvent } from '../appOnly';
import { currentInstallMode } from './device';
import { isIpad, signInLink } from '@/lib/portal/installMode';
import { qrModules } from '@/lib/portal/tools/reviewCard';
import { useLang } from '@/lib/portal/lang';
import { usePortal } from '@/lib/portal/store';
import signIn from './SignIn.module.css';
import prompts from './Prompts.module.css';
import styles from './InstallGate.module.css';


// How long to wait for Chrome's install event before showing the browser-menu steps instead.
const PROMPT_WAIT_MS = 1200;

const noSubscribe = () => () => {};
const unknownOnServer = () => null;

const shownLink = () => signInLink(location.origin, location.search);

function ShareGlyph() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3.5v11M8 7.5l4-4 4 4M8.5 10.5H6v10h12v-10h-2.5" />
    </svg>
  );
}

function PageMenuGlyph() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
      <path d="M5 7h14M5 12h14M5 17h9" />
    </svg>
  );
}

function AddGlyph() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4.5 4.5h15v15h-15zM12 8.5v7M8.5 12h7" />
    </svg>
  );
}

function MenuGlyph({ vertical }: { vertical?: boolean }) {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      {vertical
        ? <><circle cx="12" cy="5.5" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="12" cy="18.5" r="1.8" /></>
        : <><circle cx="5.5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="18.5" cy="12" r="1.8" /></>}
    </svg>
  );
}

const Glyph = ({ children }: { children: ReactNode }) => <span className={prompts.glyph}>{children}</span>;

function Steps({ steps }: { steps: { main: ReactNode; hint?: string }[] }) {
  return (
    <ol className={`${prompts.steps} ${styles.steps}`}>
      {steps.map((step, i) => (
        <li key={i} style={{ animationDelay: `${120 + i * 90}ms` }}>
          <span className={prompts.num}>{i + 1}</span>
          <span className={styles.stepText}>
            <span>{step.main}</span>
            {step.hint && <span className={styles.hint}>{step.hint}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}

function Card({ title, line, children }: { title: string; line?: string; children: ReactNode }) {
  return (
    <section className={`p-card ${styles.card}`} aria-label={title}>
      <div className={styles.cardHead}>
        <h2 className={prompts.title}>{title}</h2>
        {line && <p className={prompts.line}>{line}</p>}
      </div>
      {children}
    </section>
  );
}

/** What a visitor sees on /portal/sign-in outside the installed app: how to get BoxCutter onto their home screen. */
export function InstallGate() {
  const mode = useSyncExternalStore(noSubscribe, currentInstallMode, unknownOnServer);
  const { tx, lang } = useLang();
  const { state } = usePortal();

  // The installed app opens at the manifest's start address, so an invite has to be written into it.
  useEffect(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (link && state.invite) link.href = `/portal/manifest.webmanifest?invite=${state.invite}`;
  }, [state.invite]);

  if (mode === 'app') return null;

  return (
    <main className={`p-screen p-screen--bare ${signIn.screen} ${styles.gate}`}>
      {mode && (
        <>
          <a
            href={lang === 'es' ? '/?lang=es' : '/'}
            className={styles.back}
            onClick={(event) => {
              haptic();
              // Back to the page they came from (a tool, the home page); a shared link has none, so home.
              if (document.referrer.startsWith(location.origin) && history.length > 1) {
                event.preventDefault();
                history.back();
              }
            }}
          >
            <Icon name="arrowLeft" size={16} />
            {tx('Back', 'Volver')}
          </a>
          <header className={signIn.hero}>
            <span className={signIn.mark}><Icon name="box" size={34} stroke={2} /></span>
            <h1 className={signIn.title}>{tx('Your Jack, in your pocket.', 'Tu Jack, en tu bolsillo.')}</h1>
            <p className={`p-body-2 ${signIn.lede} ${styles.lede}`}>{tx('BoxCutter opens from your phone’s home screen, like any app.', 'BoxCutter se abre desde la pantalla de inicio de tu teléfono, como cualquier app.')}</p>
          </header>

          {(mode === 'ios-safari' || mode === 'ios-other') && <IosGuide safari={mode === 'ios-safari'} />}
          {mode === 'android' && <AndroidGuide />}
          {mode === 'in-app' && <InAppGuide />}
          {mode === 'desktop' && <DesktopGuide />}

          {/* Every Jack button on the free tools lands here, so a visitor who's only looking sees the price. */}
          {!state.invite && (
            <a href={lang === 'es' ? '/?lang=es#point' : '/#point'} className={styles.price} onClick={() => haptic()}>
              <span className={styles.priceHead}>
                {tx('New here? Jack is $250 a month.', '¿Eres nuevo? Jack cuesta $250 al mes.')}
              </span>
              <span className={styles.priceLine}>
                {tx('Setup from $500. He takes the texts, quotes and follow-ups off your plate.', 'Instalación desde $500. Se encarga de tus mensajes, cotizaciones y seguimientos.')}
              </span>
              <span className={styles.priceLink}>
                {tx('See what Jack does', 'Mira lo que hace Jack')}
                <Icon name="arrowRight" size={15} stroke={2} />
              </span>
            </a>
          )}

          <p className={signIn.fine}>
            <Icon name="lock" size={14} />
            {tx('No passwords. Keani never sees your accounts’ passwords.', 'Sin contraseñas. Keani nunca ve las contraseñas de tus cuentas.')}
          </p>
        </>
      )}
    </main>
  );
}

function safariMajor(ua: string): number {
  return Number(/Version\/(\d+)/.exec(ua)?.[1] ?? 0);
}

function IosGuide({ safari }: { safari: boolean }) {
  const { tx } = useLang();
  const ipad = isIpad(navigator.userAgent, navigator.maxTouchPoints);
  // Safari on iPhone keeps Share in the bottom toolbar; iPad Safari and Chrome put it up top on the right.
  const shareAtBottom = safari && !ipad;
  // iPhone Safari 26 hides Share inside the ≡ page menu at the left of the address bar.
  const shareInPageMenu = shareAtBottom && safariMajor(navigator.userAgent) >= 26;

  const where = !safari
    ? tx('in the address bar', 'en la barra de dirección')
    : shareAtBottom ? tx('in the bar below', 'en la barra de abajo') : tx('at the top', 'arriba');

  const firstStep = shareInPageMenu
    ? {
        main: <>{tx('Tap', 'Toca')} <Glyph><PageMenuGlyph /></Glyph> {tx('next to the address, then', 'junto a la dirección, luego')} <Glyph><ShareGlyph /></Glyph> {tx('Share', 'Compartir')}</>,
        hint: tx('No address bar? Scroll up a little.', '¿Sin barra de dirección? Desliza un poco hacia arriba.'),
      }
    : {
        main: <>{tx('Tap', 'Toca')} <Glyph><ShareGlyph /></Glyph> {tx('Share', 'Compartir')} {where}</>,
        hint: shareAtBottom ? tx('Don’t see it? Tap ⋯ first.', '¿No lo ves? Toca ⋯ primero.') : undefined,
      };

  return (
    <>
      <Card title={tx('Jack lives on your home screen', 'Jack vive en tu pantalla de inicio')} line={tx('Three taps and he’s there. You’ll sign in from the app.', 'Tres toques y ahí está. Vas a entrar desde la app.')}>
        <Steps
          steps={[
            firstStep,
            {
              main: <>{tx('Choose', 'Elige')} <Glyph><AddGlyph /></Glyph> {tx('Add to Home Screen', 'Agregar a pantalla de inicio')}</>,
              hint: tx('Scroll down if you don’t see it. Keep “Open as Web App” on.', 'Desliza hacia abajo si no lo ves. Deja “Abrir como app web” activado.'),
            },
            {
              main: <>{tx('Open', 'Abre')} <Glyph><Icon name="box" size={16} stroke={2} /></Glyph> {tx('BoxCutter from your home screen and sign in there.', 'BoxCutter desde tu pantalla de inicio y entra ahí.')}</>,
            },
          ]}
        />
      </Card>
      {/* Safari 26 draws its floating bar over fixed elements, so a pointer can't reach the ≡ button there. */}
      {!shareInPageMenu && (
        <span className={styles.pointer} data-at={shareAtBottom ? 'bottom' : 'top'} aria-hidden="true">
          <Icon name={shareAtBottom ? 'chevronDown' : 'arrowRight'} size={20} stroke={2.2} />
        </span>
      )}
    </>
  );
}

function AndroidGuide() {
  const { tx } = useLang();
  const [installEvent, setInstallEvent] = useState(savedInstallEvent);
  const [waited, setWaited] = useState(false);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as InstallPromptEvent);
    };
    const onInstalled = () => setInstalled(true);
    const timer = setTimeout(() => setWaited(true), PROMPT_WAIT_MS);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = async () => {
    if (!installEvent) return;
    // Chrome only lets each event prompt once, and rejects a reused or stale one; the menu steps cover both.
    forgetInstallEvent();
    setInstallEvent(null);
    setWaited(true);
    try {
      await installEvent.prompt();
      const { outcome } = await installEvent.userChoice;
      if (outcome === 'accepted') setInstalled(true);
    } catch {}
  };

  if (installed) {
    return (
      <Card title={tx('Done. Open BoxCutter from your home screen.', 'Listo. Abre BoxCutter desde tu pantalla de inicio.')} line={tx('Sign in there and Jack’s ready.', 'Entra ahí y Jack está listo.')}>
        <span className={styles.doneCheck}><Icon name="check" size={22} stroke={2.4} /></span>
      </Card>
    );
  }

  return (
    <Card title={tx('Jack lives on your home screen', 'Jack vive en tu pantalla de inicio')} line={tx('Add BoxCutter, then sign in from the app.', 'Agrega BoxCutter y luego entra desde la app.')}>
      {installEvent ? (
        <Button block icon="plus" onClick={() => { haptic(10); install(); }}>{tx('Add to home screen', 'Agregar a pantalla de inicio')}</Button>
      ) : waited ? (
        <Steps
          steps={[
            {
              main: <>{tx('Tap', 'Toca')} <Glyph><MenuGlyph vertical /></Glyph> {tx('your browser’s menu', 'el menú del navegador')}</>,
              hint: tx('No menu? Open this page in Chrome first.', '¿Sin menú? Abre esta página en Chrome primero.'),
            },
            { main: <>{tx('Choose', 'Elige')} <Glyph><AddGlyph /></Glyph> {tx('“Add to Home screen” or “Install app”', '“Agregar a pantalla principal” o “Instalar app”')}</> },
            { main: <>{tx('Open', 'Abre')} <Glyph><Icon name="box" size={16} stroke={2} /></Glyph> {tx('BoxCutter from your home screen and sign in there.', 'BoxCutter desde tu pantalla de inicio y entra ahí.')}</> },
          ]}
        />
      ) : (
        <div className={styles.waiting} aria-hidden="true" />
      )}
      {(installEvent || waited) && (
        <p className={styles.already}>{tx('Already added? Open BoxCutter from your home screen.', '¿Ya la agregaste? Abre BoxCutter desde tu pantalla de inicio.')}</p>
      )}
    </Card>
  );
}

function InAppGuide() {
  const { tx } = useLang();
  const toast = useToast();
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || isIpad(navigator.userAgent, navigator.maxTouchPoints);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shownLink());
      haptic(10);
      toast(tx('Link copied', 'Enlace copiado'));
    } catch {
      toast(tx('Couldn’t copy. Press and hold the address up top instead.', 'No se pudo copiar. Mantén presionada la dirección de arriba.'));
    }
  };

  return (
    <Card title={tx('This app’s browser can’t add BoxCutter to your home screen.', 'El navegador de esta app no puede agregar BoxCutter a tu pantalla de inicio.')} line={tx('Open this page in your phone’s browser and it takes a few taps.', 'Abre esta página en el navegador de tu teléfono y son unos toques.')}>
      <Steps
        steps={[
          {
            main: <>{tx('Tap', 'Toca')} <Glyph><MenuGlyph vertical={!ios} /></Glyph> {tx('the menu', 'el menú')}</>,
            hint: tx('Usually at the top right.', 'Casi siempre arriba a la derecha.'),
          },
          {
            main: ios
              ? tx('Choose “Open in Safari” or “Open in browser”', 'Elige “Abrir en Safari” o “Abrir en el navegador”')
              : tx('Choose “Open in Chrome” or “Open in browser”', 'Elige “Abrir en Chrome” o “Abrir en el navegador”'),
          },
          { main: tx('Follow the steps there to add it.', 'Sigue los pasos ahí para agregarla.') },
        ]}
      />
      <Button block variant="secondary" icon="copy" onClick={copy}>{tx('Copy link', 'Copiar enlace')}</Button>
    </Card>
  );
}

function DesktopGuide() {
  const { tx } = useLang();
  const qr = useMemo(() => qrModules(shownLink()), []);
  const typed = `${location.host}/portal/sign-in`;

  return (
    <Card title={tx('Jack lives on your phone.', 'Jack vive en tu teléfono.')}>
      <div className={styles.qrTile}>
        {/* 4-module quiet zone baked in so cameras find the edges. */}
        <svg viewBox={`-4 -4 ${qr.size + 8} ${qr.size + 8}`} shapeRendering="crispEdges" role="img" aria-label={tx('QR code for the BoxCutter sign-in page', 'Código QR para entrar a BoxCutter')}>
          <rect x="-4" y="-4" width={qr.size + 8} height={qr.size + 8} fill="#fff" />
          <path d={qr.path} fill="#0b0b0d" />
        </svg>
      </div>
      <p className={styles.scan}>{tx('Scan with your phone’s camera.', 'Escanéalo con la cámara de tu teléfono.')}</p>
      <p className={styles.typed}>
        {tx('Or type it in:', 'O escríbelo:')} <span className={styles.url}>{typed}</span>
      </p>
    </Card>
  );
}
