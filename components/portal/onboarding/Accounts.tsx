'use client';

import { useEffect, useRef, useState } from 'react';
import type { StepProps } from './steps';
import type { AccountId } from '@/lib/portal/types';
import { ACCOUNTS, accountInfo } from '@/lib/portal/catalog';
import { Button, PageHeader, PickTile, haptic } from '../ui';
import { Icon } from '../Icon';
import styles from './Accounts.module.css';

// Long enough for the chip's exit animation to finish before it leaves the list.
const CHIP_EXIT_MS = 200;

export function Accounts({ ob, set, next }: StepProps) {
  const [pulse, setPulse] = useState<{ id: AccountId; n: number } | null>(null);
  const [leaving, setLeaving] = useState<AccountId[]>([]);
  const trayRef = useRef<HTMLUListElement>(null);
  const exitTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  // Exit timers read the latest list, so two quick removals don't put the first one back.
  const accountsNow = useRef(ob.accounts);
  const lastCount = useRef(ob.accounts.length);

  const picked = ob.accounts.filter((id) => !leaving.includes(id));
  const count = picked.length;

  useEffect(() => { accountsNow.current = ob.accounts; }, [ob.accounts]);
  useEffect(() => () => exitTimers.current.forEach(clearTimeout), []);

  // A new chip lands at the end of the row; slide it into view.
  useEffect(() => {
    const tray = trayRef.current;
    if (tray && ob.accounts.length > lastCount.current) tray.scrollTo({ left: tray.scrollWidth, behavior: 'smooth' });
    lastCount.current = ob.accounts.length;
  }, [ob.accounts.length]);

  const add = (id: AccountId) => {
    set({ accounts: [...ob.accounts.filter((a) => a !== id), id] });
    setLeaving((l) => l.filter((a) => a !== id));
    setPulse((p) => ({ id, n: (p?.n ?? 0) + 1 }));
  };

  const remove = (id: AccountId) => {
    setLeaving((l) => [...l, id]);
    exitTimers.current.push(setTimeout(() => {
      set({ accounts: accountsNow.current.filter((a) => a !== id) });
      setLeaving((l) => l.filter((a) => a !== id));
    }, CHIP_EXIT_MS));
  };

  return (
    <div>
      <PageHeader
        eyebrow="Your accounts"
        title="Which accounts do you use?"
        sub="Tap the ones Jack should work in. They drop into your box."
      />

      <div className={`p-pick-grid ${styles.grid}`}>
        {ACCOUNTS.map((a) => {
          const on = picked.includes(a.id);
          return (
            <div key={a.id} className={styles.tile}>
              <PickTile icon={a.icon} label={a.label} picked={on} onToggle={() => (on ? remove(a.id) : add(a.id))} />
              {pulse?.id === a.id && on && <span key={pulse.n} className={styles.ring} aria-hidden />}
            </div>
          );
        })}
      </div>

      <p className={styles.reassure}>
        <Icon name="lock" size={16} />
        <span>You’ll connect these later on each company’s own page. Keani never sees your passwords.</span>
      </p>

      <div className="p-step-footer">
        <section className={styles.tray} aria-label="Apps Jack can read">
          <div className={styles.trayHead}>
            <span className={styles.trayTitle}><Icon name="box" size={16} />Apps Jack can read</span>
            <span key={count} className={styles.count} data-empty={count === 0} aria-live="polite">
              {count === 0 ? 'Empty' : `${count} ${count === 1 ? 'account' : 'accounts'}`}
            </span>
          </div>
          {ob.accounts.length === 0 ? (
            <p className={styles.trayEmpty}>Nothing yet. None of these is fine too.</p>
          ) : (
            <ul ref={trayRef} className={styles.chips}>
              {ob.accounts.map((id) => {
                const a = accountInfo(id);
                return (
                  <li key={id} className={styles.chip} data-leaving={leaving.includes(id)}>
                    <Icon name={a.icon} size={15} />
                    <span>{a.label}</span>
                    <button
                      type="button"
                      className={styles.chipX}
                      aria-label={`Take ${a.label} out`}
                      onClick={() => { haptic(); remove(id); }}
                    >
                      <Icon name="x" size={13} stroke={2.2} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        <Button block variant={count === 0 ? 'secondary' : 'primary'} onClick={next}>
          {count === 0 ? 'Skip for now' : 'Continue'}
        </Button>
      </div>
    </div>
  );
}
