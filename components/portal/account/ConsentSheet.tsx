'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon } from '../Icon';
import { Button, Sheet, haptic } from '../ui';
import { usePortal } from '@/lib/portal/store';
import type { AccountInfo } from '@/lib/portal/catalog';
import styles from './Connect.module.css';

type Stage = 'handoff' | 'consent' | 'connecting' | 'done';

const CONNECTING_MS = 1300;

/**
 * Stand-in for the real OAuth hand-off: in the real portal "Continue" opens the company's own sign-in page.
 * Kept generic on purpose, with no company's look copied.
 */
export function ConsentSheet({ account, onClose, onAllow }: { account: AccountInfo | null; onClose: () => void; onAllow: (account: AccountInfo) => void }) {
  const { state } = usePortal();
  const [shown, setShown] = useState(account);
  const [stage, setStage] = useState<Stage>('handoff');
  const [wasOpen, setWasOpen] = useState(!!account);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Keep the last account on screen while the sheet slides away, and start fresh on each open.
  if (account && account !== shown) setShown(account);
  if (!!account !== wasOpen) {
    setWasOpen(!!account);
    if (account) setStage('handoff');
  }

  useEffect(() => () => clearTimeout(timer.current), []);

  const close = () => { clearTimeout(timer.current); onClose(); };

  const allow = () => {
    if (!shown) return;
    setStage('connecting');
    timer.current = setTimeout(() => {
      onAllow(shown);
      haptic(18);
      setStage('done');
    }, CONNECTING_MS);
  };

  return (
    <Sheet open={!!account} onClose={close} label={shown ? `Connect ${shown.label}` : 'Connect'}>
      {shown && stage === 'handoff' && (
        <div className={styles.stage}>
          <div className={styles.handoff} aria-hidden="true">
            <span className={styles.node}><Icon name="box" size={24} /></span>
            <span className={styles.dots} />
            <span className={`${styles.node} ${styles.nodeKey}`}><Icon name="key" size={22} /></span>
            <span className={styles.dots} />
            <span className={styles.node}><Icon name={shown.icon} size={24} /></span>
          </div>
          <h2 className="p-sheet-title">Connect {shown.label}</h2>
          <p className="p-body-2">You&rsquo;ll sign in on {shown.label}&rsquo;s own page. Jack gets a limited key, never your password.</p>
          <div className={styles.actions}>
            <Button block onClick={() => setStage('consent')}>Continue to {shown.label}</Button>
            <Button variant="ghost" block onClick={close}>Not now</Button>
          </div>
        </div>
      )}

      {shown && (stage === 'consent' || stage === 'connecting') && (
        <div className={styles.stage}>
          <div className={styles.page}>
            <div className={styles.pageBar}>
              <Icon name="lock" size={13} />
              <span>{shown.label} · secure sign-in</span>
            </div>
            <div className={styles.pageBody}>
              <span className={styles.pageLogo}><Icon name={shown.icon} size={26} /></span>
              <h2 className={styles.pageTitle}>Sign in to {shown.label}</h2>
              <div className={styles.pageAccount}>
                <span className={styles.pageAvatar} aria-hidden="true">{state.user?.firstName.charAt(0) ?? 'Y'}</span>
                <span>{state.user?.email ?? 'you@yourbusiness.example'}</span>
              </div>
              <p className={styles.pageAsk}><strong>Jack from BoxCutter</strong> would like to:</p>
              <ul className={styles.scopes}>
                {shown.scopes.map((scope) => (
                  <li key={scope}><Icon name="check" size={15} stroke={2.2} />{scope}</li>
                ))}
              </ul>
              <p className="p-small">He can&rsquo;t see your password or change your account settings. You can take this back anytime.</p>
            </div>
          </div>
          <div className={styles.actions}>
            <Button block onClick={allow} disabled={stage === 'connecting'}>
              {stage === 'connecting' ? <><span className={styles.spinner} aria-hidden="true" />Connecting&hellip;</> : 'Allow'}
            </Button>
            <Button variant="ghost" block onClick={close} disabled={stage === 'connecting'}>Cancel</Button>
          </div>
        </div>
      )}

      {shown && stage === 'done' && (
        <div className={`${styles.stage} ${styles.success}`} role="status">
          <span className={styles.successMark}><Icon name="check" size={34} stroke={2.6} /></span>
          <h2 className="p-sheet-title">{shown.label} is connected</h2>
          <p className="p-body-2">Here&rsquo;s what I can do there now:</p>
          <ul className={`${styles.scopes} ${styles.scopesCentered}`}>
            {shown.scopes.map((scope) => (
              <li key={scope}><Icon name="check" size={15} stroke={2.2} />{scope}</li>
            ))}
          </ul>
          <div className={styles.actions}>
            <Button block onClick={close}>Done</Button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
