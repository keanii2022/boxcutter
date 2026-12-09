'use client';

import { useEffect, useState } from 'react';
import { Icon } from '../Icon';
import { Button, IconButton, haptic } from '../ui';
import { isIos, isStandalone, readFlag, saveFlag } from './device';
import styles from './Prompts.module.css';

const DISMISSED_KEY = 'bc-portal-install-dismissed';

// Chrome's install event isn't in the DOM typings yet.
interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function ShareGlyph() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3.5v11M8 7.5l4-4 4 4M8.5 10.5H6v10h12v-10h-2.5" />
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

/** "Add BoxCutter to your Home Screen": steps on iPhone, one-tap Install on Android/Chrome. Hidden once installed or dismissed. */
export function InstallPrompt() {
  const [hidden, setHidden] = useState(() => isStandalone() || readFlag(DISMISSED_KEY));
  const [ios] = useState(isIos);
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (hidden || ios) return;
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as InstallPromptEvent);
    };
    const onInstalled = () => setHidden(true);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [hidden, ios]);

  if (hidden || (!ios && !installEvent)) return null;

  const dismiss = () => {
    saveFlag(DISMISSED_KEY);
    setLeaving(true);
    setTimeout(() => setHidden(true), 280);
  };

  const install = async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    const { outcome } = await installEvent.userChoice;
    setInstallEvent(null);
    if (outcome === 'accepted') setHidden(true);
  };

  return (
    <section className={`p-card ${styles.prompt}`} data-leaving={leaving || undefined} aria-label="Add BoxCutter to your Home Screen">
      <div className={styles.head}>
        <span className={styles.appIcon}><Icon name="box" size={22} stroke={2} /></span>
        <div className={styles.headText}>
          <h2 className={styles.title}>Add BoxCutter to your Home Screen</h2>
          <p className={styles.line}>{ios ? 'Opens like an app, one tap from your drafts.' : 'One tap, and it opens like an app.'}</p>
        </div>
        <IconButton icon="x" label="Dismiss" onClick={dismiss} className={styles.close} />
      </div>

      {ios ? (
        <ol className={styles.steps}>
          <li>
            <span className={styles.num}>1</span>
            <span>Tap <span className={styles.glyph}><ShareGlyph /></span> Share in the toolbar</span>
          </li>
          <li>
            <span className={styles.num}>2</span>
            <span>Choose <span className={styles.glyph}><AddGlyph /></span> Add to Home Screen</span>
          </li>
        </ol>
      ) : (
        <Button block small icon="plus" onClick={() => { haptic(10); install(); }} className={styles.action}>Install</Button>
      )}
    </section>
  );
}
