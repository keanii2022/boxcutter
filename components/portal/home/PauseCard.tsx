'use client';

import { usePortal } from '@/lib/portal/store';
import { haptic, useToast } from '../ui';
import { useLang } from '@/lib/portal/lang';
import styles from './PauseCard.module.css';

/** The big stop switch. One tap either way, no "are you sure?": stopping Jack must never be harder than starting him. */
export function PauseCard() {
  const { state, setPaused } = usePortal();
  const toast = useToast();
  const { tx } = useLang();
  const paused = state.paused;

  const flip = () => {
    haptic(paused ? 10 : 20);
    setPaused(!paused);
    toast(paused ? tx('Jack is back to work.', 'Jack volvió al trabajo.') : tx('Paused. Nothing goes out.', 'En pausa. No sale nada.'));
  };

  return (
    <button type="button" role="switch" aria-checked={paused} className={styles.card} data-paused={paused} onClick={flip}>
      <span className={styles.text}>
        <span className={styles.title}>{paused ? tx('Jack is paused', 'Jack está en pausa') : tx('Pause Jack', 'Pausar a Jack')}</span>
        <span className={styles.sub}>{paused ? tx('Nothing goes out. Tap to resume.', 'No sale nada. Toca para reanudar.') : tx('Stops everything going out, right away.', 'Detiene todo lo que sale, al instante.')}</span>
      </span>
      <span className={styles.track} aria-hidden="true"><span className={styles.knob} /></span>
    </button>
  );
}
