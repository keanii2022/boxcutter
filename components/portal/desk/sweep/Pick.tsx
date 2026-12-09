'use client';

// Beat 1: the owner picks which apps Jack may read. Read-only is said once, plainly, above everything.
import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/portal/Icon';
import { Button, Sheet, haptic } from '@/components/portal/ui';
import { accountInfo } from '@/lib/portal/catalog';
import { SWEEP_READS, SWEEP_SOURCES } from '@/lib/portal/desk/sweep';
import type { AccountId } from '@/lib/portal/types';
import { signInOwner } from './words';
import s from './sweep.module.css';

const MORE: AccountId[] = (Object.keys(SWEEP_READS) as AccountId[]).filter((id) => !SWEEP_SOURCES.includes(id));

interface Props {
  picked: AccountId[];
  setPicked: (ids: AccountId[]) => void;
  isConnected: (id: AccountId) => boolean;
  connect: (id: AccountId) => void;
  again: boolean;
  onNext: () => void;
}

export function Pick({ picked, setPicked, isConnected, connect, again, onNext }: Props) {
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
        <h1 className="p-title">Let me learn your business</h1>
        <p className={s.sub}>{again ? 'Run it again to catch anything new.' : 'Pick what I can read. The more I see, the more I find.'}</p>
      </header>

      <p className={s.trust}>
        <span className={s.trustIcon}><Icon name="lock" size={18} /></span>
        <span><strong>Read-only.</strong> I can look, I can’t send, delete or change anything.</span>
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
              aria-label={connected ? accountInfo(id).label : `${accountInfo(id).label}, connect first`}
              style={{ animationDelay: `${60 + i * 40}ms` }}
              onClick={() => toggle(id)}
            >
              <span className={s.tileTop}>
                <span className={s.tileIcon}><Icon name={accountInfo(id).icon} size={22} /></span>
                {connected
                  ? <span className={s.tileCheck}>{on && <Icon name="check" size={13} stroke={2.6} />}</span>
                  : <span className={s.tileConnect}>Connect</span>}
              </span>
              <span className={s.tileLabel}>{accountInfo(id).label}</span>
              <span className={s.tileReads}>{(SWEEP_READS[id] ?? []).join(' · ')}</span>
            </button>
          );
        })}
      </div>

      {more.length > 0 && (
        <div className={s.more}>
          <span className={s.moreLabel}>Use something else?</span>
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
        <Button block disabled={!picked.length} onClick={onNext}>Next</Button>
        <p className={s.footNote}>{picked.length ? `I’ll read ${picked.length === 1 ? '1 app' : `${picked.length} apps`}` : 'Pick at least one'}</p>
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
    <Sheet open={Boolean(id)} onClose={onClose} label={info ? `Connect ${info.label}` : 'Connect'}>
      {info && shownId && (
        <div className={s.connect} data-step={step}>
          <span className={s.connectBadge}>
            <Icon name={step === 'done' ? 'check' : info.icon} size={30} stroke={step === 'done' ? 2.4 : 1.75} />
          </span>
          <h2 className="p-sheet-title">{step === 'done' ? `${info.label} connected` : `Connect ${info.label}`}</h2>
          <p className={s.connectLine}>
            {shares
              ? 'You’ll share it with me as view-only. You can unshare it any time.'
              : `You’ll sign in on ${signInOwner(shownId)}’s own page and pick read-only. I never see your password.`}
          </p>
          <ul className={s.connectReads}>
            {(SWEEP_READS[shownId] ?? []).map((r) => (
              <li key={r}><Icon name="check" size={15} stroke={2.2} />{r}</li>
            ))}
          </ul>
          <Button block disabled={step !== 'ask'} onClick={() => setStep('going')}>
            {step === 'ask' ? (shares ? 'Share it' : `Continue to ${signInOwner(shownId)}`) : step === 'going' ? 'Waiting for the OK...' : 'Connected'}
          </Button>
          {step === 'ask' && <Button variant="ghost" block onClick={onClose}>Not now</Button>}
        </div>
      )}
    </Sheet>
  );
}
