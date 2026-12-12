'use client';

// Beat 1: the owner picks which apps Jack may read. Read-only is said once, plainly, above everything.
import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/portal/Icon';
import { Button, Sheet, haptic } from '@/components/portal/ui';
import { accountInfo } from '@/lib/portal/catalog';
import { SWEEP_READ_FROM, SWEEP_SOURCES, sweepReads } from '@/lib/portal/desk/sweep';
import { useLang } from '@/lib/portal/lang';
import type { AccountId } from '@/lib/portal/types';
import { signInOwner } from './words';
import s from './sweep.module.css';

const MORE: AccountId[] = SWEEP_READ_FROM.filter((id) => !SWEEP_SOURCES.includes(id));

interface Props {
  picked: AccountId[];
  setPicked: (ids: AccountId[]) => void;
  isConnected: (id: AccountId) => boolean;
  connect: (id: AccountId) => void;
  again: boolean;
  onNext: () => void;
}

export function Pick({ picked, setPicked, isConnected, connect, again, onNext }: Props) {
  const { tx } = useLang();
  const [asking, setAsking] = useState<AccountId | null>(null);
  // Extra apps join the grid once they're connected or picked, so the grid only shows what matters.
  const tiles = [...SWEEP_SOURCES, ...MORE.filter((id) => isConnected(id) || picked.includes(id))];
  const more = MORE.filter((id) => !tiles.includes(id));

  const toggle = (id: AccountId) => {
    if (!isConnected(id)) { setAsking(id); return; }
    haptic(10);
    setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]);
  };

  return (
    <>
      <header className={s.head}>
        <h1 className="p-title">{tx('Let me learn your business', 'Déjame conocer tu negocio')}</h1>
        <p className={s.sub}>{again ? tx('Run it again to catch anything new.', 'Hazlo otra vez para encontrar lo nuevo.') : tx('Pick what I can read. The more I see, the more I find.', 'Elige qué puedo leer. Entre más veo, más encuentro.')}</p>
      </header>

      <p className={s.trust}>
        <span className={s.trustIcon}><Icon name="lock" size={18} /></span>
        <span><strong>{tx('Read-only.', 'Solo lectura.')}</strong> {tx('I can look, I can’t send, delete or change anything.', 'Puedo mirar, pero no puedo enviar, borrar ni cambiar nada.')}</span>
      </p>

      <div className={s.tiles}>
        {tiles.map((id, i) => {
          const on = picked.includes(id);
          const connected = isConnected(id);
          return (
            <button
              key={id}
              type="button"
              className={s.tile}
              aria-pressed={on}
              aria-label={connected ? accountInfo(id).label : tx(`${accountInfo(id).label}, connect first`, `${accountInfo(id).label}, conéctalo primero`)}
              style={{ animationDelay: `${60 + i * 40}ms` }}
              onClick={() => toggle(id)}
            >
              <span className={s.tileTop}>
                <span className={s.tileIcon}><Icon name={accountInfo(id).icon} size={22} /></span>
                {connected
                  ? <span className={s.tileCheck}>{on && <Icon name="check" size={13} stroke={2.6} />}</span>
                  : <span className={s.tileConnect}>{tx('Connect', 'Conectar')}</span>}
              </span>
              <span className={s.tileLabel}>{accountInfo(id).label}</span>
              <span className={s.tileReads}>{sweepReads(id).join(' · ')}</span>
            </button>
          );
        })}
      </div>

      {more.length > 0 && (
        <div className={s.more}>
          <span className={s.moreLabel}>{tx('Use something else?', '¿Usas otra cosa?')}</span>
          <div className={s.moreChips}>
            {more.map((id) => (
              <button key={id} type="button" className={s.moreChip} onClick={() => toggle(id)}>
                <Icon name={accountInfo(id).icon} size={15} />
                {accountInfo(id).label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="p-step-footer">
        <Button block disabled={!picked.length} onClick={onNext}>{tx('Next', 'Siguiente')}</Button>
        <p className={s.footNote}>{picked.length
          ? tx(`I’ll read ${picked.length === 1 ? '1 app' : `${picked.length} apps`}`, `Voy a leer ${picked.length === 1 ? '1 app' : `${picked.length} apps`}`)
          : tx('Pick at least one', 'Elige al menos una')}</p>
      </div>

      <ConnectSheet
        id={asking}
        onClose={() => setAsking(null)}
        onConnected={(id) => {
          connect(id);
          setPicked(picked.includes(id) ? picked : [...picked, id]);
          setAsking(null);
        }}
      />
    </>
  );
}

/** A quick stand-in for the real sign-in: the owner lands on the company's own page and picks read-only. */
function ConnectSheet({ id, onClose, onConnected }: { id: AccountId | null; onClose: () => void; onConnected: (id: AccountId) => void }) {
  const { tx } = useLang();
  const [step, setStep] = useState<'ask' | 'going' | 'done'>('ask');
  const [shownId, setShownId] = useState(id);
  const [openedFor, setOpenedFor] = useState(id);
  // Each time the sheet opens (even for the same app) it starts fresh.
  if (id !== openedFor) { setOpenedFor(id); if (id) { setShownId(id); setStep('ask'); } }
  const connectedRef = useRef(onConnected);
  useEffect(() => { connectedRef.current = onConnected; });

  useEffect(() => {
    if (step === 'going') {
      const t = setTimeout(() => { setStep('done'); haptic(16); }, 950);
      return () => clearTimeout(t);
    }
    if (step === 'done' && shownId) {
      const t = setTimeout(() => connectedRef.current(shownId), 750);
      return () => clearTimeout(t);
    }
  }, [step, shownId]);

  const info = shownId ? accountInfo(shownId) : null;
  const shares = info?.connect === 'export';
  return (
    <Sheet open={Boolean(id)} onClose={onClose} label={info ? tx(`Connect ${info.label}`, `Conectar ${info.label}`) : tx('Connect', 'Conectar')}>
      {info && shownId && (
        <div className={s.connect} data-step={step}>
          <span className={s.connectBadge}>
            <Icon name={step === 'done' ? 'check' : info.icon} size={30} stroke={step === 'done' ? 2.4 : 1.75} />
          </span>
          <h2 className="p-sheet-title">{step === 'done' ? tx(`${info.label} connected`, `${info.label} conectado`) : tx(`Connect ${info.label}`, `Conectar ${info.label}`)}</h2>
          <p className={s.connectLine}>
            {shares
              ? tx('You’ll share it with me as view-only. You can unshare it any time.', 'Me lo compartes como solo lectura. Puedes dejar de compartirlo cuando quieras.')
              : tx(
                `You’ll sign in on ${signInOwner(shownId)}’s own page and pick read-only. I never see your password.`,
                `Entras en la página de ${signInOwner(shownId)} y eliges solo lectura. Nunca veo tu contraseña.`,
              )}
          </p>
          <ul className={s.connectReads}>
            {sweepReads(shownId).map((r) => (
              <li key={r}><Icon name="check" size={15} stroke={2.2} />{r}</li>
            ))}
          </ul>
          <Button block disabled={step !== 'ask'} onClick={() => setStep('going')}>
            {step === 'ask'
              ? (shares ? tx('Share it', 'Compartir') : tx(`Continue to ${signInOwner(shownId)}`, `Seguir a ${signInOwner(shownId)}`))
              : step === 'going' ? tx('Waiting for the OK...', 'Esperando el OK...') : tx('Connected', 'Conectado')}
          </Button>
          {step === 'ask' && <Button variant="ghost" block onClick={onClose}>{tx('Not now', 'Ahora no')}</Button>}
        </div>
      )}
    </Sheet>
  );
}
