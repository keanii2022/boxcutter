'use client';

import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useRouter } from 'next/navigation';
import { usePortal } from '@/lib/portal/store';
import { useLang } from '@/lib/portal/lang';
import { FRESH_ONBOARDING } from '@/lib/portal/seed';
import type { Onboarding } from '@/lib/portal/types';
import { Button, haptic } from '../ui';
import { Icon } from '../Icon';
import { STEPS } from './steps';
import s from './Flow.module.css';
import './Flow.transitions.css';

// The progress bar covers the cards they answer; Getting ready and Done play on their own.
const PROGRESS_STEPS = STEPS.findIndex((step) => step.id === 'ready');
const EDGE_SWIPE_ZONE = 28;
const EDGE_SWIPE_DISTANCE = 80;

type Dir = 'forward' | 'back';

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function Flow() {
  const { state, update } = usePortal();
  const { tx } = useLang();
  const ob = state.onboarding;
  // Decided once: finishing the flow flips done to true, and that should not swap in the "all set" screen.
  const [doneOnArrival, setDoneOnArrival] = useState(ob.done);
  const [welcomeBack, setWelcomeBack] = useState(!ob.done && ob.step > 0);
  // Only set when the browser can't do view transitions, so the card animates itself instead.
  const [cssDir, setCssDir] = useState<Dir | null>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!welcomeBack) return;
    const t = setTimeout(() => setWelcomeBack(false), 3800);
    return () => clearTimeout(t);
  }, [welcomeBack]);

  const pushed = useRef(0);
  const stepRef = useRef(0);
  useEffect(() => {
    stepRef.current = ob.step;
  });
  useEffect(() => {
    window.history.replaceState({ ...window.history.state, obStep: stepRef.current }, '');
    const onPop = (e: PopStateEvent) => {
      const target = e.state?.obStep;
      if (typeof target !== 'number' || target === stepRef.current) return;
      pushed.current = Math.max(0, pushed.current + (target < stepRef.current ? -1 : 1));
      const dir: Dir = target < stepRef.current ? 'back' : 'forward';
      slideTo(dir, () => update((st) => ({ ...st, onboarding: { ...st.onboarding, step: target } })), setCssDir);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [update]);

  const set = (patch: Partial<Onboarding>) => update((st) => ({ ...st, onboarding: { ...st.onboarding, ...patch } }));

  if (doneOnArrival) {
    return (
      <AllSet
        onRestart={!state.demo ? undefined : () => {
          update((st) => ({ ...st, onboarding: { ...FRESH_ONBOARDING } }));
          setDoneOnArrival(false);
        }}
      />
    );
  }

  const step = Math.min(Math.max(ob.step, 0), STEPS.length - 1);
  const { Component } = STEPS[step];
  const inProgress = step < PROGRESS_STEPS;
  const canGoBack = step > 0 && inProgress;

  const go = (target: number, dir: Dir) => slideTo(dir, () => set({ step: target }), setCssDir);

  // Each card gets a browser history entry, so the phone's back gesture steps back a card instead of leaving the app.
  const next = () => {
    const target = Math.min(step + 1, STEPS.length - 1);
    go(target, 'forward');
    window.history.pushState({ obStep: target }, '');
    pushed.current += 1;
  };
  const back = () => {
    if (step === 0) return;
    // A resumed sign-up has no entries of ours behind it, so step back in place.
    if (pushed.current > 0) window.history.back();
    else {
      go(step - 1, 'back');
      window.history.replaceState({ obStep: step - 1 }, '');
    }
  };

  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    swipe.current = canGoBack && t.clientX <= EDGE_SWIPE_ZONE ? { x: t.clientX, y: t.clientY } : null;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = swipe.current;
    swipe.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    if (dx > EDGE_SWIPE_DISTANCE && Math.abs(t.clientY - start.y) < dx * 0.6) {
      haptic();
      back();
    }
  };

  return (
    <main className={`p-screen p-screen--bare ${s.flow}`} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      {inProgress && (
        <div className={s.bar}>
          <button
            type="button"
            className={`p-icon-btn ${s.back}`}
            aria-label={tx('Back', 'Atrás')}
            onClick={() => { haptic(); back(); }}
            disabled={!canGoBack}
            data-hidden={!canGoBack}
          >
            <Icon name="arrowLeft" size={20} />
          </button>
          <div
            className={s.progress}
            role="progressbar"
            aria-label={tx('Sign-up progress', 'Avance del registro')}
            aria-valuemin={1}
            aria-valuemax={PROGRESS_STEPS}
            aria-valuenow={step + 1}
            aria-valuetext={tx(`${STEPS[step].label}, step ${step + 1} of ${PROGRESS_STEPS}`, `${STEPS[step].es}, paso ${step + 1} de ${PROGRESS_STEPS}`)}
          >
            {STEPS.slice(0, PROGRESS_STEPS).map((card, i) => (
              <span key={card.id} className={s.segment}>
                <span className={s.fill} data-filled={i <= step} />
              </span>
            ))}
          </div>
          {welcomeBack && <p className={s.welcomeBack} role="status">{tx('Welcome back, picking up where you left off.', 'Qué bueno verte de nuevo, seguimos donde te quedaste.')}</p>}
        </div>
      )}
      <div key={step} className={s.card} data-dir={cssDir ?? undefined}>
        <Component
          ob={ob}
          set={set}
          next={next}
          back={back}
          firstName={state.user?.firstName}
          gift={state.invite === 'founding-gift'}
        />
      </div>
    </main>
  );
}

function AllSet({ onRestart }: { onRestart?: () => void }) {
  const router = useRouter();
  const { tx } = useLang();
  return (
    <main className={`p-screen p-screen--bare ${s.allSet}`}>
      <div className={s.allSetBody}>
        <span className={s.allSetMark}><Icon name="check" size={30} stroke={2.2} /></span>
        <h1 className="p-title">{tx('Your sign-up is done', 'Tu registro está completo')}</h1>
        <p className="p-body-2">{tx('Keani has your answers and takes it from here.', 'Keani tiene tus respuestas y sigue desde aquí.')}</p>
      </div>
      <div className="p-step-footer">
        <Button block icon="arrowRight" onClick={() => router.push('/portal')}>{tx('Go to your portal', 'Ir a tu portal')}</Button>
        {onRestart && <Button variant="ghost" block onClick={onRestart}>{tx('Start the sign-up over (demo)', 'Empezar el registro de nuevo (demo)')}</Button>}
      </div>
    </main>
  );
}

/** Moves to another card with the slide for its direction: a view transition where the browser has one, else the card's own CSS animation. */
function slideTo(dir: Dir, change: () => void, setCssDir: (dir: Dir) => void) {
  const apply = () => {
    change();
    window.scrollTo(0, 0);
  };
  const root = document.documentElement;
  if (typeof document.startViewTransition === 'function' && !prefersReducedMotion()) {
    root.dataset.obDir = dir;
    const transition = document.startViewTransition(() => flushSync(apply));
    transition.finished.finally(() => { delete root.dataset.obDir; });
  } else {
    setCssDir(dir);
    apply();
  }
}
