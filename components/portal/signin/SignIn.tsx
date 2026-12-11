'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { usePortal } from '@/lib/portal/store';
import { demoState, freshClient } from '@/lib/portal/seed';
import { carryToolsInto } from '@/lib/portal/tools/publicTools';
import { Icon } from '../Icon';
import { Button, haptic, useToast } from '../ui';
import { CODE_LENGTH, CodeInput } from './CodeInput';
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
  const { state, update } = usePortal();
  const [stage, setStage] = useState<Stage>('choose');
  const [direction, setDirection] = useState<'forward' | 'back'>('forward');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState(emptyCode);
  const [invalid, setInvalid] = useState(false);
  const [shaking, setShaking] = useState(false);
  const [resendIn, setResendIn] = useState(RESEND_SECONDS);
  const [googleBusy, setGoogleBusy] = useState(false);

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

  const continueWithGoogle = () => {
    setGoogleBusy(true);
    // Pretend Google handed back an email: same path as the email code, so a returning owner resumes and a new one signs up.
    // The sample business opens only from a ?demo link.
    const demo = new URLSearchParams(window.location.search).has('demo');
    setTimeout(() => {
      if (demo) {
        update(() => demoState());
        router.push('/portal');
        return;
      }
      if (state.user && state.signedOut) {
        update((s) => ({ ...s, signedOut: false }));
        router.push(state.onboarding.done ? '/portal' : '/portal/welcome');
        return;
      }
      update((s) => carryToolsInto({ ...freshClient('owner@gmail.example'), invite: s.invite }));
      router.push('/portal/welcome');
    }, 650);
  };

  const sendCode = (e: FormEvent) => {
    e.preventDefault();
    if (!looksLikeEmail(email)) return shake();
    setCode(emptyCode());
    setResendIn(RESEND_SECONDS);
    go('code');
  };

  const resend = () => {
    haptic();
    setCode(emptyCode());
    setInvalid(false);
    setResendIn(RESEND_SECONDS);
    toast(`New code sent to ${email.trim()}`);
  };

  const verify = (digits: string[]) => {
    if (digits.some((d) => !d)) return shake();
    haptic(14);
    (document.activeElement as HTMLElement | null)?.blur();
    go('done');
    setTimeout(() => {
      const same = state.user?.email.toLowerCase() === email.trim().toLowerCase();
      if (same) {
        update((s) => ({ ...s, signedOut: false }));
        router.push(state.onboarding.done ? '/portal' : '/portal/welcome');
        return;
      }
      // Keep an invite link's gift through sign-in.
      update((s) => carryToolsInto({ ...freshClient(email.trim()), invite: s.invite }));
      router.push('/portal/welcome');
    }, 1100);
  };

  const onCodeChange = (digits: string[]) => {
    setCode(digits);
    setInvalid(false);
    // Like native code screens: the last digit submits on its own.
    if (digits.every(Boolean) && code.some((d) => !d)) verify(digits);
  };

  const compact = stage !== 'choose';

  return (
    <main className={`p-screen p-screen--bare ${styles.screen}`}>
      <header className={styles.hero} data-compact={compact || undefined}>
        <span className={styles.mark}><Icon name="box" size={34} stroke={2} /></span>
        <h1 className={styles.title}>Your Jack, in your pocket.</h1>
        <p className={`p-body-2 ${styles.lede}`}>See what&apos;s waiting, OK it in a tap, pause him anytime.</p>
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
                {googleBusy ? <span className={styles.spinner} aria-label="Signing in" /> : <><GMark /> Continue with Google</>}
              </button>
              <div className={styles.or} aria-hidden="true"><span>or</span></div>
              <Button variant="secondary" block icon="mail" onClick={() => go('email')}>Continue with email</Button>
            </div>
          )}

          {stage === 'email' && (
            <form className={styles.stack} onSubmit={sendCode} noValidate>
              <BackButton onClick={() => go('choose')} />
              <div className={styles.faceHead}>
                <h2 className="p-title-m">What&apos;s your email?</h2>
                <p className="p-small">I&apos;ll send you a 6-digit code. Nothing to remember.</p>
              </div>
              <input
                className={`p-field ${styles.emailField}`}
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="send"
                placeholder="you@business.com"
                aria-label="Email"
                aria-invalid={invalid || undefined}
                data-invalid={invalid || undefined}
                value={email}
                onChange={(e) => { setEmail(e.target.value); setInvalid(false); }}
                autoFocus
              />
              {invalid && <p className={styles.error} role="alert">That email doesn&apos;t look quite right.</p>}
              <button type="submit" className="p-btn p-btn--primary p-btn--block" onClick={() => haptic()}>Send code</button>
            </form>
          )}

          {stage === 'code' && (
            <form className={styles.stack} onSubmit={(e) => { e.preventDefault(); verify(code); }} noValidate>
              <BackButton onClick={() => go('email')} label="Change email" />
              <div className={styles.faceHead}>
                <h2 className="p-title-m">Check your email</h2>
                <p className="p-small">I sent a code to <strong className={styles.sentTo}>{email.trim()}</strong></p>
              </div>
              <CodeInput digits={code} onChange={onCodeChange} invalid={invalid} />
              {invalid && <p className={styles.error} role="alert">Enter all 6 digits.</p>}
              <button type="submit" className="p-btn p-btn--primary p-btn--block" onClick={() => haptic()}>Continue</button>
              <div className={styles.codeFoot}>
                {resendIn > 0 ? (
                  <span className={styles.resendWait}>Resend code in 0:{String(resendIn).padStart(2, '0')}</span>
                ) : (
                  <button type="button" className={styles.resend} onClick={resend}>Resend code</button>
                )}
                <span className={styles.demoNote}>Demo: any 6 digits work</span>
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
              <p className="p-title-m">You&apos;re in</p>
              <p className="p-small">Setting things up for you…</p>
            </div>
          )}
        </div>
      </div>

      <p className={styles.fine}>
        <Icon name="lock" size={14} />
        No passwords. Keani never sees your accounts&apos; passwords.
      </p>
    </main>
  );
}

function BackButton({ onClick, label = 'Back' }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" className={styles.back} onClick={() => { haptic(); onClick(); }}>
      <Icon name="arrowLeft" size={17} />
      {label}
    </button>
  );
}
