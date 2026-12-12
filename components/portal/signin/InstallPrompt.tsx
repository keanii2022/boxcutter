'use client';

import { useEffect, useState } from 'react';
import { Icon } from '../Icon';
import { Button, IconButton, haptic } from '../ui';
import { isIos, isStandalone, readFlag, saveFlag } from './device';
import { useLang } from '@/lib/portal/lang';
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
  const { tx } = useLang();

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
    <section className={`p-card ${styles.prompt}`} data-leaving={leaving || undefined} aria-label={tx('Add BoxCutter to your Home Screen', 'Agrega BoxCutter a tu pantalla de inicio')}>
      <div className={styles.head}>
        <span className={styles.appIcon}><Icon name="box" size={22} stroke={2} /></span>
        <div className={styles.headText}>
          <h2 className={styles.title}>{tx('Add BoxCutter to your Home Screen', 'Agrega BoxCutter a tu pantalla de inicio')}</h2>
          <p className={styles.line}>{ios ? tx('Opens like an app, one tap from your drafts.', 'Se abre como una app, a un toque de tus borradores.') : tx('One tap, and it opens like an app.', 'Un toque y se abre como una app.')}</p>
        </div>
        <IconButton icon="x" label={tx('Dismiss', 'Cerrar')} onClick={dismiss} className={styles.close} />
      </div>

      {ios ? (
        <ol className={styles.steps}>
          <li>
            <span className={styles.num}>1</span>
            <span>{tx('Tap', 'Toca')} <span className={styles.glyph}><ShareGlyph /></span> {tx('Share in the toolbar', 'Compartir en la barra')}</span>
          </li>
          <li>
            <span className={styles.num}>2</span>
            <span>{tx('Choose', 'Elige')} <span className={styles.glyph}><AddGlyph /></span> {tx('Add to Home Screen', 'Agregar a pantalla de inicio')}</span>
          </li>
        </ol>
      ) : (
        <Button block small icon="plus" onClick={() => { haptic(10); install(); }} className={styles.action}>{tx('Install', 'Instalar')}</Button>
      )}
    </section>
  );
}
