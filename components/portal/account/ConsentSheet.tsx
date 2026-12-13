'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon } from '../Icon';
import { Button, Sheet, haptic } from '../ui';
import { usePortal } from '@/lib/portal/store';
import { accountInfo, type AccountInfo } from '@/lib/portal/catalog';
import { useLang } from '@/lib/portal/lang';
import styles from './Connect.module.css';

type Stage = 'handoff' | 'consent' | 'connecting' | 'done';

const CONNECTING_MS = 1300;

/**
 * Stand-in for the real OAuth hand-off: in the real portal "Continue" opens the company's own sign-in page.
 * Kept generic on purpose, with no company's look copied.
 */
export function ConsentSheet({ account, onClose, onAllow }: { account: AccountInfo | null; onClose: () => void; onAllow: (account: AccountInfo) => void }) {
  const { state } = usePortal();
  const { tx } = useLang();
  const [held, setShown] = useState(account);
  // Looked up fresh so a language switch mid-sheet shows the new words.
  const shown = held && accountInfo(held.id);
  const [stage, setStage] = useState<Stage>('handoff');
  const [wasOpen, setWasOpen] = useState(!!account);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Keep the last account on screen while the sheet slides away, and start fresh on each open.
  if (account && account !== held) setShown(account);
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
    <Sheet open={!!account} onClose={close} label={shown ? tx(`Connect ${shown.label}`, `Conectar ${shown.label}`) : tx('Connect', 'Conectar')}>
      {shown && stage === 'handoff' && (
        <div className={styles.stage}>
          <div className={styles.handoff} aria-hidden="true">
            <span className={styles.node}><Icon name="box" size={24} /></span>
            <span className={styles.dots} />
            <span className={`${styles.node} ${styles.nodeKey}`}><Icon name="key" size={22} /></span>
            <span className={styles.dots} />
            <span className={styles.node}><Icon name={shown.icon} size={24} /></span>
          </div>
          <h2 className="p-sheet-title">{tx(`Connect ${shown.label}`, `Conectar ${shown.label}`)}</h2>
          <p className="p-body-2">{tx(`You’ll sign in on ${shown.label}’s own page. Jack gets a limited key, never your password.`, `Vas a entrar en la página de ${shown.label}. Jack recibe una llave limitada, nunca tu contraseña.`)}</p>
          <div className={styles.actions}>
            <Button block onClick={() => setStage('consent')}>{tx(`Continue to ${shown.label}`, `Seguir a ${shown.label}`)}</Button>
            <Button variant="ghost" block onClick={close}>{tx('Not now', 'Ahora no')}</Button>
          </div>
        </div>
      )}

      {shown && (stage === 'consent' || stage === 'connecting') && (
        <div className={styles.stage}>
          <div className={styles.page}>
            <div className={styles.pageBar}>
              <Icon name="lock" size={13} />
              <span>{shown.label} · {tx('secure sign-in', 'acceso seguro')}</span>
            </div>
            <div className={styles.pageBody}>
              <span className={styles.pageLogo}><Icon name={shown.icon} size={26} /></span>
              <h2 className={styles.pageTitle}>{tx(`Sign in to ${shown.label}`, `Entra a ${shown.label}`)}</h2>
              <div className={styles.pageAccount}>
                <span className={styles.pageAvatar} aria-hidden="true">{state.user?.firstName.charAt(0) ?? tx('Y', 'T')}</span>
                <span>{state.user?.email ?? tx('you@yourbusiness.example', 'tu@tunegocio.example')}</span>
              </div>
              <p className={styles.pageAsk}><strong>{tx('Jack from BoxCutter', 'Jack de BoxCutter')}</strong>{tx(' would like to:', ' quiere:')}</p>
              <ul className={styles.scopes}>
                {shown.scopes.map((scope) => (
                  <li key={scope}><Icon name="check" size={15} stroke={2.2} />{scope}</li>
                ))}
              </ul>
              <p className="p-small">{tx('He can’t see your password or change your account settings. You can take this back anytime.', 'No puede ver tu contraseña ni cambiar la configuración de tu cuenta. Puedes quitarle esto cuando quieras.')}</p>
            </div>
          </div>
          <div className={styles.actions}>
            <Button block onClick={allow} disabled={stage === 'connecting'}>
              {stage === 'connecting' ? <><span className={styles.spinner} aria-hidden="true" />{tx('Connecting…', 'Conectando…')}</> : tx('Allow', 'Permitir')}
            </Button>
            <Button variant="ghost" block onClick={close} disabled={stage === 'connecting'}>{tx('Cancel', 'Cancelar')}</Button>
          </div>
        </div>
      )}

      {shown && stage === 'done' && (
        <div className={`${styles.stage} ${styles.success}`} role="status">
          <span className={styles.successMark}><Icon name="check" size={34} stroke={2.6} /></span>
          <h2 className="p-sheet-title">{tx(`${shown.label} is connected`, `${shown.label} está conectada`)}</h2>
          <p className="p-body-2">{tx('Here’s what I can do there now:', 'Esto es lo que ya puedo hacer ahí:')}</p>
          <ul className={`${styles.scopes} ${styles.scopesCentered}`}>
            {shown.scopes.map((scope) => (
              <li key={scope}><Icon name="check" size={15} stroke={2.2} />{scope}</li>
            ))}
          </ul>
          <div className={styles.actions}>
            <Button block onClick={close}>{tx('Done', 'Listo')}</Button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
