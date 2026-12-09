'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { Icon } from '../Icon';
import { Button, PageHeader, Row, Sheet, haptic, useToast } from '../ui';
import { nowIso, usePortal } from '@/lib/portal/store';
import { ACCOUNTS, accountInfo, type AccountInfo } from '@/lib/portal/catalog';
import type { AccountId, Connection } from '@/lib/portal/types';
import { ConsentSheet } from './ConsentSheet';
import { isConnectTask, tickChecklist } from './checklistMatch';
import { shortDate } from './dates';
import styles from './Connect.module.css';

// Invented contact points for the demo (555-01xx is reserved for fiction).
const JACK_EMAIL = 'jack@boxcutter.example';
const JACK_NUMBER = '(415) 555-0142';

// Accounts without a company sign-in get a few plain steps instead.
const MANUAL_STEPS: Partial<Record<AccountId, string[]>> = {
  'iphone-texts': [
    `Keani sets you up with a business number: ${JACK_NUMBER}.`,
    'Forward your business texts to Jack’s number.',
    'Send it a quick hi so he knows it works.',
  ],
  spreadsheet: ['Open your sheet.', `Share it with Jack at ${JACK_EMAIL}.`, 'View only is enough. He just reads it.'],
  website: ['Open your contact form settings.', `Add ${JACK_EMAIL} as a second address.`, 'Send yourself a test message.'],
  yelp: ['Open your Yelp business account’s email settings.', 'Turn on review alerts.', `Forward them to ${JACK_EMAIL}.`],
};

export function Connect() {
  const { state, update, logHistory } = usePortal();
  const toast = useToast();
  const [connecting, setConnecting] = useState<AccountInfo | null>(null);
  const [disconnecting, setDisconnecting] = useState<AccountInfo | null>(null);
  const [lastDisconnect, setLastDisconnect] = useState<AccountInfo | null>(null);
  const [picking, setPicking] = useState(false);
  const closeConsent = useCallback(() => setConnecting(null), []);
  const closeDisconnect = useCallback(() => setDisconnecting(null), []);
  const closePicker = useCallback(() => setPicking(false), []);
  // Keeps the confirm text on screen while its sheet slides away.
  if (disconnecting && disconnecting !== lastDisconnect) setLastDisconnect(disconnecting);

  const total = state.connections.length;
  const connected = state.connections.filter((c) => c.status === 'connected').length;
  const next = state.connections.find((c) => c.status !== 'connected');
  const notListed = ACCOUNTS.filter((a) => !state.connections.some((c) => c.account === a.id));

  const setConnection = (id: AccountId, change: Partial<Connection>) =>
    update((s) => ({ ...s, connections: s.connections.map((c) => (c.account === id ? { ...c, ...change } : c)) }));

  const markConnected = (info: AccountInfo) => {
    update((s) =>
      tickChecklist(
        { ...s, connections: s.connections.map((c) => (c.account === info.id ? { ...c, status: 'connected', scopes: info.scopes, at: nowIso() } : c)) },
        isConnectTask(info),
      ),
    );
    logHistory('you', `Connected ${info.label}`);
  };

  const markManualDone = (info: AccountInfo) => {
    haptic(18);
    markConnected(info);
    toast(`${info.label} is set up`);
  };

  const disconnect = () => {
    if (!disconnecting) return;
    setConnection(disconnecting.id, { status: 'revoked', scopes: [], at: nowIso() });
    logHistory('you', `Disconnected ${disconnecting.label}`);
    toast(`${disconnecting.label} disconnected`);
    setDisconnecting(null);
  };

  const add = (info: AccountInfo) => {
    update((s) => ({ ...s, connections: [...s.connections, { account: info.id, status: 'todo', scopes: [] }] }));
    setPicking(false);
    if (info.connect === 'oauth') setTimeout(() => setConnecting(info), 320);
    else toast(`Added ${info.label}`);
  };

  return (
    <main className="p-screen">
      <Link href="/portal/account" className="p-back" onClick={() => haptic()}>
        <Icon name="arrowLeft" size={18} /> Account
      </Link>
      <PageHeader title="Connect your accounts" sub="So Jack can read and draft where you already work. You stay in charge of each one." />

      {total === 0 ? (
        <div className={`p-list ${styles.add}`}>
          <Row icon="plus" title="Connect your first account" sub="Jack can’t start until he can read something." onClick={() => setPicking(true)} chevron />
        </div>
      ) : (
      <section className={`p-card ${styles.progress}`} aria-label={`${connected} of ${total} connected`}>
        <ProgressRing done={connected} total={total} />
        <div className={styles.progressText}>
          <span className={styles.progressCount}>{connected} of {total} connected</span>
          <span className="p-small">{next ? `Next up: ${accountInfo(next.account).label}` : 'All set. Jack has what he needs.'}</span>
        </div>
      </section>
      )}

      <ul className={styles.cards}>
        {state.connections.map((c, i) => (
          <AccountCard
            key={c.account}
            connection={c}
            index={i}
            onConnect={setConnecting}
            onManualDone={markManualDone}
            onDisconnect={setDisconnecting}
          />
        ))}
      </ul>

      {total > 0 && notListed.length > 0 && (
        <div className={`p-list ${styles.add}`}>
          <Row icon="plus" title="Add another account" onClick={() => setPicking(true)} chevron />
        </div>
      )}

      <p className={styles.footnote}>
        <Icon name="shield" size={15} />
        You can also revoke Jack&rsquo;s access from each account&rsquo;s own settings, anytime.
      </p>

      <ConsentSheet account={connecting} onClose={closeConsent} onAllow={markConnected} />

      <Sheet open={!!disconnecting} onClose={closeDisconnect} label="Disconnect account">
        {lastDisconnect && <DisconnectBody info={lastDisconnect} onConfirm={disconnect} onCancel={closeDisconnect} />}
      </Sheet>

      <Sheet open={picking} onClose={closePicker} title="Add an account">
        <p className="p-body-2">Pick one and I&rsquo;ll walk you through it.</p>
        <div className={`p-list ${styles.pickList}`}>
          {notListed.map((a) => (
            <Row key={a.id} icon={a.icon} title={a.label} sub={a.connect === 'oauth' ? 'Sign in on their page' : 'A few quick steps'} onClick={() => add(a)} chevron />
          ))}
        </div>
      </Sheet>
    </main>
  );
}

function AccountCard({ connection, index, onConnect, onManualDone, onDisconnect }: {
  connection: Connection;
  index: number;
  onConnect: (info: AccountInfo) => void;
  onManualDone: (info: AccountInfo) => void;
  onDisconnect: (info: AccountInfo) => void;
}) {
  const info = accountInfo(connection.account);
  const isOn = connection.status === 'connected';
  const steps = MANUAL_STEPS[info.id];

  return (
    <li className={`p-card ${styles.card}`} data-status={connection.status} style={{ animationDelay: `${index * 60}ms` }}>
      <div className={styles.cardHead}>
        <span className={styles.cardIcon}><Icon name={info.icon} size={22} /></span>
        <span className={styles.cardName}>{info.label}</span>
        {isOn ? (
          <span className="p-badge p-badge--green"><Icon name="check" size={12} stroke={2.6} />Connected</span>
        ) : connection.status === 'revoked' ? (
          <span className="p-badge p-badge--quiet">Off</span>
        ) : (
          <span className="p-badge">To do</span>
        )}
      </div>

      {isOn ? (
        <>
          <ul className={styles.scopes}>
            {connection.scopes.map((scope) => (
              <li key={scope}><Icon name="check" size={15} stroke={2.2} />{scope}</li>
            ))}
          </ul>
          <div className={styles.cardFoot}>
            <span className="p-small">{connection.at ? `Since ${shortDate(connection.at)}` : 'Connected'}</span>
            <button type="button" className={styles.disconnect} onClick={() => { haptic(); onDisconnect(info); }}>Disconnect</button>
          </div>
        </>
      ) : info.connect === 'oauth' ? (
        <div className={styles.cardFoot}>
          <span className="p-small">
            {connection.status === 'revoked' ? `Disconnected${connection.at ? ` ${shortDate(connection.at)}` : ''}` : 'Takes about a minute'}
          </span>
          <Button small onClick={() => onConnect(info)}>{connection.status === 'revoked' ? 'Reconnect' : 'Connect'}</Button>
        </div>
      ) : (
        <>
          <ol className={styles.steps}>
            {(steps ?? info.scopes).map((step) => <li key={step}>{step}</li>)}
          </ol>
          <div className={styles.cardFoot}>
            <span className="p-small">No sign-in needed</span>
            <Button small variant="secondary" icon="check" onClick={() => onManualDone(info)}>Mark as done</Button>
          </div>
        </>
      )}
    </li>
  );
}

function DisconnectBody({ info, onConfirm, onCancel }: { info: AccountInfo; onConfirm: () => void; onCancel: () => void }) {
  const loses = info.connect === 'oauth'
    ? `I won’t be able to ${info.scopes.map((s) => s.charAt(0).toLowerCase() + s.slice(1)).join(' or ')} anymore.`
    : `I’ll stop getting anything from ${info.label}.`;
  return (
    <div className={styles.stage}>
      <span className={styles.warnMark}><Icon name="alert" size={26} /></span>
      <h2 className="p-sheet-title">Disconnect {info.label}?</h2>
      <p className="p-body-2">
        {loses} Anything that needs {info.label} waits until you reconnect.
      </p>
      <div className={styles.actions}>
        <Button variant="danger" block onClick={onConfirm}>Disconnect</Button>
        <Button variant="secondary" block onClick={onCancel}>Keep it connected</Button>
      </div>
    </div>
  );
}

function ProgressRing({ done, total }: { done: number; total: number }) {
  const r = 26;
  const circumference = 2 * Math.PI * r;
  const share = total ? done / total : 0;
  return (
    <span className={styles.ring}>
      <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r={r} className={styles.ringTrack} />
        <circle
          cx="32" cy="32" r={r}
          className={styles.ringFill}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - share)}
        />
      </svg>
      <span className={styles.ringLabel}>{done}/{total}</span>
    </span>
  );
}
