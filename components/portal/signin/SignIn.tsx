'use client';

import type { Session } from '@supabase/supabase-js';
import { useRouter } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { usePortal } from '@/lib/portal/store';
import { both, tr, useLang } from '@/lib/portal/lang';
import { auth, realSignIn, signedInAs, startSignupEmails } from '@/lib/portal/auth';
import { demoState, freshClient } from '@/lib/portal/seed';
import { carryToolsInto } from '@/lib/portal/tools/publicTools';
import { watchGoogleReturn } from '@/lib/portal/googleReturn';
import { Icon } from '../Icon';
import { Button, haptic, useToast } from '../ui';
import { inApp } from '../appOnly';
import { CODE_LENGTH, CodeInput } from './CodeInput';
import { isIos } from './device';
import { InstallGate } from './InstallGate';
import styles from './SignIn.module.css';

type Stage = 'choose' | 'email' | 'code' | 'done';
const ORDER: Stage[] = ['choose', 'email', 'code', 'done'];
const RESEND_SECONDS = 30;
const emptyCode = () => Array<string>(CODE_LENGTH).fill('');
const looksLikeEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());

/** Not Google's logo: a single-color "G" in the same line style as the portal icons. */
function GMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
      <path d="M18.4 6.6A8 8 0 1 0 20 12.6H12.6" />
    </svg>
  );
}

export function SignIn() {
  const router = useRouter();
  const toast = useToast();
  const { state, update, syncNow } = usePortal();
  const { tx, txt } = useLang();
  const [installed] = useState(inApp);
  // The sample business opens from a ?demo link in any browser; everyone else signs in inside the app.
  const [demoLink] = useState(() => new URLSearchParams(window.location.search).has('demo'));
  // On Android, Google can hand back to a browser tab instead of the installed app; they share storage there,
  // so finishing the sign-in in the tab still signs the app in.
  const [googleReturn] = useState(() => new URLSearchParams(window.location.search).has('code'));
  // In an iPhone home-screen app, Google's page opens in a separate browser sheet that can't hand the
  // session back to the app, so the app signs in with an emailed code only.
  const [googleOffered] = useState(() => demoLink || !(installed && isIos()));
  const [stage, setStage] = useState<Stage>(googleOffered ? 'choose' : 'email');
  const [direction, setDirection] = useState<'forward' | 'back'>('forward');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState(emptyCode);
  const [invalid, setInvalid] = useState(false);
  const [shaking, setShaking] = useState(false);
  const [resendIn, setResendIn] = useState(RESEND_SECONDS);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [codeError, setCodeError] = useState(() => both('Enter all 6 digits.', 'Escribe los 6 dígitos.'));

  const go = (next: Stage) => {
    setDirection(ORDER.indexOf(next) > ORDER.indexOf(stage) ? 'forward' : 'back');
    setStage(next);
    setInvalid(false);
  };

  const shake = () => {
    haptic(30);
    setInvalid(true);
    setShaking(true);
  };

  // The card's height follows whichever face is showing, so the turn reads as one surface.
  const faceRef = useRef<HTMLDivElement>(null);
  const [cardHeight, setCardHeight] = useState<number>();
  useLayoutEffect(() => {
    const face = faceRef.current;
    if (!face) return;
    const observer = new ResizeObserver(() => setCardHeight(face.offsetHeight));
    observer.observe(face);
    return () => observer.disconnect();
  }, [stage]);

  useEffect(() => {
    if (stage !== 'code' || resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [stage, resendIn]);

  // A returning owner picks up where they were; anyone new starts the welcome steps.
  // The sign-in is the same either way, so there is no separate "sign up".
  const enter = async (signedInEmail: string, firstName = '') => {
    if (realSignIn) void startSignupEmails();
    const same = state.user?.email.toLowerCase() === signedInEmail.toLowerCase();
    if (same) {
      update((s) => ({ ...s, signedOut: false }));
    } else {
      // Keep an invite link's gift through sign-in.
      update((s) => {
        const fresh = freshClient(signedInEmail);
        return carryToolsInto({ ...fresh, user: { ...fresh.user!, firstName }, invite: s.invite });
      });
    }
    // On a new phone or a cleared browser their saved portal comes down from the server before choosing
    // between home and the welcome steps.
    const synced = await syncNow();
    router.push(synced.onboarding.done ? '/portal' : '/portal/welcome');
  };

  // Coming back from Google: the client has already traded the code in the URL for a session.
  useEffect(() => {
    if (!realSignIn || !(installed || googleReturn)) return;
    const params = new URLSearchParams(window.location.search);
    if (params.has('error_description')) {
      toast(tr('Google sign-in didn’t finish. Try again.', 'No se terminó de entrar con Google. Inténtalo otra vez.'));
      return;
    }
    if (!params.has('code')) return;
    // The ?code= only exists in the browser, so the spinner can't be the first render's state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setGoogleBusy(true);
    return watchGoogleReturn<Session>({
      subscribe: (listener) => {
        const { data } = auth().onAuthStateChange(listener);
        return () => data.subscription.unsubscribe();
      },
      onSession: (session) => {
        const who = signedInAs(session.user);
        void enter(who.email, who.firstName);
      },
      onFail: () => {
        setGoogleBusy(false);
        toast(tr('Google sign-in didn’t finish. Try again.', 'No se terminó de entrar con Google. Inténtalo otra vez.'));
        // A dead ?code= would retry and fail again on every reload.
        const rest = new URLSearchParams(window.location.search);
        rest.delete('code');
        const query = rest.toString();
        router.replace(`${window.location.pathname}${query ? `?${query}` : ''}`);
      },
    });
    // Runs once, on the page Google sends them back to.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A ?demo link only ever opens the sample business: no real account, no emails. On Android the browser and
  // the installed app share storage, so a real owner's desk is never swapped for the sample.
  const openSample = () => {
    if (state.user && !state.demo && !state.signedOut) {
      toast(tx('You’re already signed in. Open BoxCutter from your home screen.', 'Ya entraste. Abre BoxCutter desde tu pantalla de inicio.'));
      return;
    }
    setGoogleBusy(true);
    setTimeout(() => {
      update(() => demoState());
      router.push('/portal');
    }, 650);
  };

  const continueWithGoogle = async () => {
    if (demoLink) return openSample();
    setGoogleBusy(true);
    if (!realSignIn) {
      setTimeout(() => enter('owner@gmail.example'), 650);
      return;
    }
    const { error } = await auth().signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/portal/sign-in` },
    });
    if (error) {
      setGoogleBusy(false);
      toast(tx('Couldn’t reach Google. Try again.', 'No pudimos conectar con Google. Inténtalo otra vez.'));
    }
  };

  const mailCode = async () => {
    if (!realSignIn) return true;
    setSending(true);
    const { error } = await auth().signInWithOtp({ email: email.trim(), options: {
        shouldCreateUser: true,
        // Supabase's built-in mailer sends a sign-in link, not the code, until custom email is set up.
        emailRedirectTo: `${window.location.origin}/portal/sign-in`,
      },
    });
    setSending(false);
    if (error) toast(error.status === 429
      ? tx('Too many codes for now. Try again in a few minutes.', 'Demasiados códigos por ahora. Inténtalo en unos minutos.')
      : tx('Couldn’t send the code. Try again.', 'No se pudo enviar el código. Inténtalo otra vez.'));
    return !error;
  };

  const sendCode = async (e: FormEvent) => {
    e.preventDefault();
    if (!looksLikeEmail(email)) return shake();
    if (!(await mailCode())) return;
    setCode(emptyCode());
    setResendIn(RESEND_SECONDS);
    go('code');
  };

  const resend = async () => {
    haptic();
    setCode(emptyCode());
    setInvalid(false);
    if (!(await mailCode())) return;
    setResendIn(RESEND_SECONDS);
    toast(tx(`New code sent to ${email.trim()}`, `Código nuevo enviado a ${email.trim()}`));
  };

  const verify = async (digits: string[]) => {
    if (digits.some((d) => !d)) {
      setCodeError(both('Enter all 6 digits.', 'Escribe los 6 dígitos.'));
      return shake();
    }
    haptic(14);
    if (realSignIn) {
      const { data, error } = await auth().verifyOtp({ email: email.trim(), token: digits.join(''), type: 'email' });
      if (error || !data.user) {
        setCodeError(error?.status === 429
          ? both('Too many tries. Wait a minute, then try again.', 'Demasiados intentos. Espera un minuto y vuelve a intentar.')
          : both('That code didn’t work. Check it, or send a new one.', 'Ese código no funcionó. Revísalo o pide uno nuevo.'));
        return shake();
      }
    }
    (document.activeElement as HTMLElement | null)?.blur();
    go('done');
    setTimeout(() => enter(email.trim()), 1100);
  };

  const onCodeChange = (digits: string[]) => {
    setCode(digits);
    setInvalid(false);
    // Like native code screens: the last digit submits on its own.
    if (digits.every(Boolean) && code.some((d) => !d)) verify(digits);
  };

  const compact = stage !== 'choose';

  if (!installed && !demoLink && !googleReturn) return <InstallGate />;

  return (
    <main className={`p-screen p-screen--bare ${styles.screen}`}>
      <header className={styles.hero} data-compact={compact || undefined}>
        <span className={styles.mark}><Icon name="box" size={34} stroke={2} /></span>
        <h1 className={styles.title}>{tx('Your Jack, in your pocket.', 'Tu Jack, en tu bolsillo.')}</h1>
        <p className={`p-body-2 ${styles.lede}`}>{tx('See what’s waiting, OK it in a tap, pause him anytime.', 'Ve lo que espera, dale tu OK con un toque, páusalo cuando quieras.')}</p>
      </header>

      {/* +2 covers the card's top and bottom border. */}
      <div
        className={`p-card ${styles.card}`}
        style={{ height: cardHeight === undefined ? undefined : cardHeight + 2 }}
        data-shake={shaking || undefined}
        onAnimationEnd={(e) => { if (e.target === e.currentTarget) setShaking(false); }}
      >
        <div key={stage} ref={faceRef} className={styles.face} data-direction={direction}>
          {stage === 'choose' && (
            <div className={styles.stack}>
              <button
                type="button"
                className={`p-btn p-btn--block ${styles.google}`}
                onClick={() => { haptic(); continueWithGoogle(); }}
                disabled={googleBusy}
              >
                {googleBusy ? <span className={styles.spinner} aria-label={tx('Signing in', 'Entrando')} /> : <><GMark /> {tx('Continue with Google', 'Seguir con Google')}</>}
              </button>
              <div className={styles.or} aria-hidden="true"><span>{tx('or', 'o')}</span></div>
              <Button variant="secondary" block icon="mail" onClick={() => (demoLink ? openSample() : go('email'))}>{tx('Continue with email', 'Seguir con correo')}</Button>
            </div>
          )}

          {stage === 'email' && (
            <form className={styles.stack} onSubmit={sendCode} noValidate>
              {googleOffered && <BackButton onClick={() => go('choose')} />}
              <div className={styles.faceHead}>
                <h2 className="p-title-m">{tx('What’s your email?', '¿Cuál es tu correo?')}</h2>
                <p className="p-small">{tx('I’ll send you a 6-digit code. Nothing to remember.', 'Te mando un código de 6 dígitos. Nada que recordar.')}</p>
              </div>
              <input
                className={`p-field ${styles.emailField}`}
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="send"
                placeholder={tx('you@business.com', 'tu@negocio.com')}
                aria-label={tx('Email', 'Correo')}
                aria-invalid={invalid || undefined}
                data-invalid={invalid || undefined}
                value={email}
                onChange={(e) => { setEmail(e.target.value); setInvalid(false); }}
                autoFocus
              />
              {invalid && <p className={styles.error} role="alert">{tx('That email doesn’t look quite right.', 'Ese correo no se ve del todo bien.')}</p>}
              <button type="submit" className="p-btn p-btn--primary p-btn--block" onClick={() => haptic()} disabled={sending}>
                {sending ? tx('Sending…', 'Enviando…') : tx('Send code', 'Enviar código')}
              </button>
            </form>
          )}

          {stage === 'code' && (
            <form className={styles.stack} onSubmit={(e) => { e.preventDefault(); verify(code); }} noValidate>
              <BackButton onClick={() => go('email')} label={tx('Change email', 'Cambiar correo')} />
              <div className={styles.faceHead}>
                <h2 className="p-title-m">{tx('Check your email', 'Revisa tu correo')}</h2>
                <p className="p-small">{tx('I sent a code to ', 'Te mandé un código a ')}<strong className={styles.sentTo}>{email.trim()}</strong></p>
              </div>
              <CodeInput digits={code} onChange={onCodeChange} invalid={invalid} />
              {invalid && <p className={styles.error} role="alert">{txt(codeError)}</p>}
              <button type="submit" className="p-btn p-btn--primary p-btn--block" onClick={() => haptic()}>{tx('Continue', 'Seguir')}</button>
              <div className={styles.codeFoot}>
                {resendIn > 0 ? (
                  <span className={styles.resendWait}>{tx('Resend code in', 'Reenviar código en')} 0:{String(resendIn).padStart(2, '0')}</span>
                ) : (
                  <button type="button" className={styles.resend} onClick={resend}>{tx('Resend code', 'Reenviar código')}</button>
                )}
                <span className={styles.demoNote}>{realSignIn ? tx('Use the 6-digit code from the email, not the link.', 'Usa el código de 6 dígitos del correo, no el enlace.') : tx('Demo: any 6 digits work', 'Demo: sirve cualquier código de 6 dígitos')}</span>
              </div>
            </form>
          )}

          {stage === 'done' && (
            <div className={styles.done} role="status">
              <span className={styles.check}>
                <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 12.5 10 17.5 19 7.5" pathLength={1} />
                </svg>
              </span>
              <p className="p-title-m">{tx('You’re in', 'Ya entraste')}</p>
              <p className="p-small">{tx('Setting things up for you…', 'Preparando todo para ti…')}</p>
            </div>
          )}
        </div>
      </div>

      <p className={styles.fine}>
        <Icon name="lock" size={14} />
        {tx('No passwords. Keani never sees your accounts’ passwords.', 'Sin contraseñas. Keani nunca ve las contraseñas de tus cuentas.')}
      </p>
    </main>
  );
}

function BackButton({ onClick, label }: { onClick: () => void; label?: string }) {
  const { tx } = useLang();
  return (
    <button type="button" className={styles.back} onClick={() => { haptic(); onClick(); }}>
      <Icon name="arrowLeft" size={17} />
      {label ?? tx('Back', 'Atrás')}
    </button>
  );
}
