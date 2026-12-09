'use client';

import { usePortal } from '@/lib/portal/store';
import { haptic, useToast } from '../ui';
import styles from './PauseCard.module.css';

/** The big stop switch. One tap either way, no "are you sure?": stopping Jack must never be harder than starting him. */
export function PauseCard() {
  const { state, setPaused } = usePortal();
  const toast = useToast();
  const paused = state.paused;

  const flip = () => {
    haptic(paused ? 10 : 20);
    setPaused(!paused);
    toast(paused ? 'Jack is back to work.' : 'Paused. Nothing goes out.');
  };

  return (
    <button type="button" role="switch" aria-checked={paused} className={styles.card} data-paused={paused} onClick={flip}>
      <span className={styles.text}>
        <span className={styles.title}>{paused ? 'Jack is paused' : 'Pause Jack'}</span>
        <span className={styles.sub}>{paused ? 'Nothing goes out. Tap to resume.' : 'Stops everything going out, right away.'}</span>
      </span>
      <span className={styles.track} aria-hidden="true"><span className={styles.knob} /></span>
    </button>
  );
}
