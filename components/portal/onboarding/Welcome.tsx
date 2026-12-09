'use client';

import { useState, type CSSProperties } from 'react';
import type { StepProps } from './steps';
import { Button } from '../ui';
import { Icon } from '../Icon';
import { usePortal } from '@/lib/portal/store';
import { guessTrade, TRADES } from '@/lib/portal/trades';
import type { IconName, Trade } from '@/lib/portal/types';
import styles from './Welcome.module.css';

const NEXT_UP: { icon: IconName; title: string; line: string }[] = [
  { icon: 'sparkle', title: 'Pick what I take on', line: 'A few taps, no typing' },
  { icon: 'plug', title: 'Connect your accounts', line: 'Only the ones you use' },
  { icon: 'signature', title: 'Check your plan and sign', line: 'You can pause me anytime' },
];

const slot = (i: number) => ({ '--i': i }) as CSSProperties;

export function Welcome({ next, firstName, gift }: StepProps) {
  const { state, update } = usePortal();
  // Decided once, so the fields don't vanish the moment the name is saved.
  const [askDetails] = useState(() => !state.user?.firstName || !state.user?.business);
  const [name, setName] = useState(state.user?.firstName ?? '');
  const [business, setBusiness] = useState(state.user?.business ?? '');
  // Follows the business name as they type, until they tap a chip themselves.
  const [pickedTrade, setPickedTrade] = useState<Trade | undefined>(state.user?.trade);
  const trade = pickedTrade ?? guessTrade(business);
  const ready = !askDetails || (name.trim() !== '' && business.trim() !== '');

  const go = () => {
    if (!ready) return;
    if (askDetails) {
      const details = { firstName: name.trim(), business: business.trim(), trade };
      update((s) => ({ ...s, user: s.user ? { ...s.user, ...details } : { ...details, email: '' } }));
    }
    next();
  };

  // Each piece rises in on its own slot; the gift banner, when there is one, takes the first.
  let i = gift ? 1 : 0;

  return (
    <div className={styles.welcome}>
      {gift && (
        <div className={`${styles.gift} ${styles.rise}`} style={slot(0)}>
          <span className={styles.giftIcon}><Icon name="gift" size={20} /></span>
          <p>Keani set this one up for you: your first agent is on the house.</p>
        </div>
      )}

      <div className={`${styles.mark} ${styles.rise}`} style={slot(i++)} aria-hidden="true">
        <Icon name="box" size={30} />
      </div>
      <h1 className={`p-title ${styles.title} ${styles.rise}`} style={slot(i++)}>
        {!askDetails && firstName ? `Hi ${firstName}` : 'Welcome'}
      </h1>
      <p className={`${styles.intro} ${styles.rise}`} style={slot(i++)}>
        I&apos;m Jack. I take the busywork off your plate, and nothing goes out without your OK.
      </p>

      {askDetails && (
        <div className={`${styles.fields} ${styles.rise}`} style={slot(i++)}>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Your first name</span>
            <input
              className="p-field"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="given-name"
              autoCapitalize="words"
              enterKeyHint="next"
            />
          </label>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Your business name</span>
            <input
              className="p-field"
              value={business}
              onChange={(e) => setBusiness(e.target.value)}
              autoComplete="organization"
              autoCapitalize="words"
              enterKeyHint="go"
              onKeyDown={(e) => { if (e.key === 'Enter') go(); }}
            />
          </label>
          <div className={styles.field} role="group" aria-labelledby="welcome-trade">
            <span id="welcome-trade" className={styles.fieldLabel}>What kind of work?</span>
            <div className={styles.trades}>
              {TRADES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`p-chip ${styles.trade}`}
                  aria-pressed={trade === t.id}
                  onClick={() => setPickedTrade(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <section className={`${styles.next} ${styles.rise}`} style={slot(i++)} aria-labelledby="welcome-next">
        <div className={styles.nextHead}>
          <h2 id="welcome-next" className={styles.nextTitle}>What&apos;s next</h2>
          <span className={styles.time}><Icon name="clock" size={15} />About 3 minutes</span>
        </div>
        <ol className={styles.steps}>
          {NEXT_UP.map((item, n) => (
            <li key={item.title} className={styles.step}>
              <span className={styles.stepNum}>{n + 1}</span>
              <span className={styles.stepText}>
                <span className={styles.stepTitle}>{item.title}</span>
                <span className={styles.stepLine}>{item.line}</span>
              </span>
              <span className={styles.stepIcon}><Icon name={item.icon} size={18} /></span>
            </li>
          ))}
        </ol>
      </section>

      <div className={`p-step-footer ${styles.rise}`} style={slot(i)}>
        <Button block onClick={go} disabled={!ready}>
          Let&apos;s go <Icon name="arrowRight" size={18} />
        </Button>
      </div>
    </div>
  );
}
