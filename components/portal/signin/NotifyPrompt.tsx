'use client';

import { useState } from 'react';
import { usePortal } from '@/lib/portal/store';
import { Icon } from '../Icon';
import { Button, IconButton } from '../ui';
import { isIos, isStandalone, readFlag, saveFlag } from './device';
import styles from './Prompts.module.css';

const DISMISSED_KEY = 'bc-portal-notify-dismissed';

type Phase = 'ask' | 'needs-home-screen' | 'on' | 'blocked';

function startingPhase(): Phase | null {
  if (readFlag(DISMISSED_KEY)) return null;
  // iPhone only offers notifications to web apps opened from the Home Screen (iOS 16.4+).
  if (!('Notification' in window)) return isIos() && !isStandalone() ? 'needs-home-screen' : null;
  return Notification.permission === 'default' ? 'ask' : null;
}

function sampleNudge(waiting: number) {
  const title = 'Jack';
  const options = { body: `${waiting} drafts waiting`, icon: '/portal/apple-icon', tag: 'bc-drafts' };
  try {
    new Notification(title, options);
  } catch {
    // Android Chrome only shows notifications through a service worker; skip quietly if there isn't one.
    navigator.serviceWorker?.getRegistration().then((reg) => reg?.showNotification(title, options)).catch(() => {});
  }
}

/** "Get a nudge when drafts are waiting": asks for notification permission, or explains the iPhone Home Screen step. */
export function NotifyPrompt() {
  const { state } = usePortal();
  const [phase, setPhase] = useState(startingPhase);
  const [leaving, setLeaving] = useState(false);

  if (!phase) return null;

  const close = (remember: boolean, delay = 0) => {
    if (remember) saveFlag(DISMISSED_KEY);
    setTimeout(() => setLeaving(true), delay);
    setTimeout(() => setPhase(null), delay + 280);
  };

  const allow = async () => {
    const result = await Notification.requestPermission();
    if (result === 'granted') {
      setPhase('on');
      sampleNudge(state.drafts.filter((d) => d.status === 'waiting').length || 3);
      close(false, 1800);
    } else if (result === 'denied') {
      setPhase('blocked');
    }
  };

  if (phase === 'on') {
    return (
      <section className={`p-card ${styles.prompt} ${styles.on}`} data-leaving={leaving || undefined} role="status">
        <span className={styles.onCheck}><Icon name="check" size={18} stroke={2.4} /></span>
        <p className={styles.title}>Nudges are on. I&apos;ll tap you when drafts are waiting.</p>
      </section>
    );
  }

  return (
    <section className={`p-card ${styles.prompt}`} data-leaving={leaving || undefined} aria-label="Notifications">
      <div className={styles.head}>
        <span className={`${styles.appIcon} ${styles.bell}`}><Icon name="bell" size={21} /></span>
        <div className={styles.headText}>
          <h2 className={styles.title}>Get a nudge when drafts are waiting</h2>
          <p className={styles.line}>
            {phase === 'ask' && 'Just a heads-up when something needs your OK. Nothing else.'}
            {phase === 'needs-home-screen' && 'On iPhone, add BoxCutter to your Home Screen first (iOS 16.4 or newer), then open it from there to turn this on.'}
            {phase === 'blocked' && 'Notifications are off in your browser settings. You can turn them on there anytime.'}
          </p>
        </div>
        <IconButton icon="x" label="Dismiss" onClick={() => close(true)} className={styles.close} />
      </div>
      {phase === 'ask' && (
        <div className={styles.actions}>
          <Button small variant="ghost" onClick={() => close(true)}>Not now</Button>
          <Button small icon="bell" onClick={allow}>Allow</Button>
        </div>
      )}
    </section>
  );
}
