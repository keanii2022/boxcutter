'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Icon } from '../Icon';
import { Button, PageHeader, Row, Sheet, haptic, useToast } from '../ui';
import { nowIso, usePortal } from '@/lib/portal/store';
import { accountInfo, accountLabel, accounts, scopeText, type AccountInfo } from '@/lib/portal/catalog';
import { both, tr, useLang } from '@/lib/portal/lang';
import type { AccountId, Connection } from '@/lib/portal/types';
import { ConsentSheet } from './ConsentSheet';
import { jackRuns, requestConnection, syncSignedIn } from '@/lib/portal/access';
import { connectGmail, disconnectGmail, useJackWork } from '@/lib/portal/jackWork';
import type { GmailStatus } from '@/lib/jackWork/connect';
import { isConnectTask, tickChecklist } from './checklistMatch';
import { shortDate } from './dates';
import styles from './Connect.module.css';

// Invented contact points for the sample business only (555-01xx is reserved for fiction).
const JACK_EMAIL = 'jack@boxcutter.example';
const JACK_NUMBER = '(415) 555-0142';

// Accounts without a company sign-in get a few plain steps instead.
const manualSteps = (id: AccountId): string[] | undefined => ({
  'iphone-texts': [
    tr(`Keani sets you up with a business number: ${JACK_NUMBER}.`, `Keani te da un número de negocio: ${JACK_NUMBER}.`),
    tr('Forward your business texts to Jack’s number.', 'Reenvía los textos de tu negocio al número de Jack.'),
    tr('Send it a quick hi so he knows it works.', 'Mándale un hola rápido para que sepa que funciona.'),
  ],
  spreadsheet: [
    tr('Open your sheet.', 'Abre tu hoja.'),
    tr(`Share it with Jack at ${JACK_EMAIL}.`, `Compártela con Jack en ${JACK_EMAIL}.`),
    tr('View only is enough. He just reads it.', 'Con permiso de solo ver basta. Él solo la lee.'),
  ],
  website: [
    tr('Open your contact form settings.', 'Abre la configuración de tu formulario de contacto.'),
    tr(`Add ${JACK_EMAIL} as a second address.`, `Agrega ${JACK_EMAIL} como segundo correo.`),
    tr('Send yourself a test message.', 'Mándate un mensaje de prueba.'),
  ],
  yelp: [
    tr('Open your Yelp business account’s email settings.', 'Abre la configuración de correo de tu cuenta de negocio en Yelp.'),
    tr('Turn on review alerts.', 'Activa los avisos de reseñas.'),
    tr(`Forward them to ${JACK_EMAIL}.`, `Reenvíalos a ${JACK_EMAIL}.`),
  ],
} as Partial<Record<AccountId, string[]>>)[id];

/**
 * A real owner's account they connect themself on the company's own sign-in page (Google, so far).
 * missing = signed in, but this account's boxes weren't ticked; calendarMissing = the same, seen from the Gmail card.
 */
type SelfConnect = { status: 'todo' | 'connected' | 'expired' | 'missing'; calendarMissing?: boolean; busy: boolean; onConnect: () => void };

// Gmail and Google Calendar share one Google sign-in; the calendar can be missing from an older one.
function googleCard(id: AccountId, gmail: Exclude<GmailStatus, 'off'>): SelfConnect['status'] | null {
  if (id === 'gmail') return gmail === 'no-calendar' ? 'connected' : gmail;
  if (id === 'google-calendar') return gmail === 'no-calendar' ? 'missing' : gmail;
  return null;
}

export function Connect() {
  const { state, update, logHistory } = usePortal();
  const toast = useToast();
  const { tx, lang } = useLang();
  const work = useJackWork(!state.demo);
  const [googleBusy, setGoogleBusy] = useState(false);
  // Gmail is the owner's to connect once the server can take it; until then it stays with Keani.
  const gmail = work.gmail && work.gmail !== 'off' ? work.gmail : null;
  const [connecting, setConnecting] = useState<AccountInfo | null>(null);
  const [disconnecting, setDisconnecting] = useState<AccountInfo | null>(null);
  const [lastDisconnect, setLastDisconnect] = useState<AccountInfo | null>(null);
  const [picking, setPicking] = useState(false);
  const closeConsent = useCallback(() => setConnecting(null), []);
  const closeDisconnect = useCallback(() => setDisconnecting(null), []);
  const closePicker = useCallback(() => setPicking(false), []);
  // Keeps the confirm text on screen while its sheet slides away.
  if (disconnecting && disconnecting !== lastDisconnect) setLastDisconnect(disconnecting);

  // The company sign-in sheet and the manual steps are the sample's. A real owner picks accounts and asks
  // Keani, who connects them on the setup call and marks them connected from the admin view.
  const runs = jackRuns(state);

  // The server knows whether Gmail is really connected; the card and the checklist follow it.
  useEffect(() => {
    if (!gmail || gmail === 'expired') return;
    const info = accountInfo('gmail');
    const calendar = accountInfo('google-calendar');
    update((s) => {
      const withGmail = syncSignedIn(s, 'gmail', gmail === 'connected' || gmail === 'no-calendar', info.scopes, nowIso());
      const marked = withGmail === s ? s : tickChecklist(withGmail, isConnectTask(info));
      const withCalendar = syncSignedIn(marked, 'google-calendar', gmail === 'connected', calendar.scopes, nowIso());
      return withCalendar === marked ? marked : tickChecklist(withCalendar, isConnectTask(calendar));
    });
  }, [gmail, update]);

  const startGoogle = async () => {
    setGoogleBusy(true);
    const started = await connectGmail({ businessName: state.user?.business ?? '', language: lang, email: state.user?.email });
    if (!started) {
      setGoogleBusy(false);
      toast(tx('Couldn’t reach Google. Try again.', 'No pudimos conectar con Google. Inténtalo otra vez.'));
    }
  };
  const selfConnect = (id: AccountId): SelfConnect | undefined => {
    const status = !runs && gmail ? googleCard(id, gmail) : null;
    return status ? { status, calendarMissing: id === 'gmail' && gmail === 'no-calendar', busy: googleBusy, onConnect: startGoogle } : undefined;
  };

  const total = state.connections.length;
  const connected = state.connections.filter((c) => c.status === 'connected').length;
  const next = state.connections.find((c) => c.status !== 'connected');
  const notListed = accounts().filter((a) => !state.connections.some((c) => c.account === a.id));

  const setConnection = (id: AccountId, change: Partial<Connection>) =>
    update((s) => ({ ...s, connections: s.connections.map((c) => (c.account === id ? { ...c, ...change } : c)) }));

  const markConnected = (info: AccountInfo) => {
    update((s) =>
      tickChecklist(
        { ...s, connections: s.connections.map((c) => (c.account === info.id ? { ...c, status: 'connected', scopes: info.scopes, at: nowIso() } : c)) },
        isConnectTask(info),
      ),
    );
    logHistory('you', both(`Connected ${accountLabel(info.id, 'en')}`, `Conectó ${accountLabel(info.id, 'es')}`));
  };

  const markManualDone = (info: AccountInfo) => {
    haptic(18);
    markConnected(info);
    toast(tx(`${info.label} is set up`, `${info.label} quedó listo`));
  };

  const disconnect = async () => {
    if (!disconnecting) return;
    if (selfConnect(disconnecting.id)) {
      if (!(await disconnectGmail())) {
        toast(tx('Couldn’t disconnect. Try again.', 'No se pudo desconectar. Inténtalo otra vez.'));
        return;
      }
      void work.refresh();
    }
    setConnection(disconnecting.id, { status: 'revoked', scopes: [], at: nowIso() });
    logHistory('you', both(`Disconnected ${accountLabel(disconnecting.id, 'en')}`, `Desconectó ${accountLabel(disconnecting.id, 'es')}`));
    toast(tx(`${disconnecting.label} disconnected`, `${disconnecting.label} desconectado`));
    setDisconnecting(null);
  };

  const ask = (info: AccountInfo) => {
    haptic(14);
    update((s) => requestConnection(s, info.id, nowIso()));
    logHistory('you', both(`Asked Keani to connect ${accountLabel(info.id, 'en')}`, `Le pidió a Keani conectar ${accountLabel(info.id, 'es')}`));
    toast(tx(`Sent to Keani: ${info.label}`, `Enviado a Keani: ${info.label}`));
  };

  const add = (info: AccountInfo) => {
    update((s) => ({ ...s, connections: [...s.connections, { account: info.id, status: 'todo', scopes: [] }] }));
    setPicking(false);
    if (!runs) toast(tx(`Added ${info.label}`, `Se agregó ${info.label}`));
    else if (info.connect === 'oauth') setTimeout(() => setConnecting(info), 320);
    else toast(tx(`Added ${info.label}`, `Se agregó ${info.label}`));
  };

  return (
    <main className="p-screen">
      <Link href="/portal/account" className="p-back" onClick={() => haptic()}>
        <Icon name="arrowLeft" size={18} /> {tx('Account', 'Cuenta')}
      </Link>
      <PageHeader
        title={runs ? tx('Connect your accounts', 'Conecta tus cuentas') : tx('Your accounts', 'Tus cuentas')}
        sub={runs
          ? tx('So Jack can read and draft where you already work. You stay in charge of each one.', 'Para que Jack lea y escriba borradores donde ya trabajas. Tú mandas en cada una.')
          : gmail
            ? tx('Pick where you already work. Gmail you connect yourself, on Google’s own page. Keani sets up the rest with you on your call.', 'Elige dónde ya trabajas. Gmail lo conectas tú, en la página de Google. Keani configura lo demás contigo en tu llamada.')
            : tx('Pick where you already work. Keani connects each one with you on your setup call; nothing here signs in for you.', 'Elige dónde ya trabajas. Keani conecta cada una contigo en tu llamada; aquí nada entra por ti.')} />

      {total === 0 ? (
        <div className={`p-list ${styles.add}`}>
          <Row icon="plus" title={tx('Connect your first account', 'Conecta tu primera cuenta')} sub={runs ? tx('Jack can’t start until he can read something.', 'Jack no puede empezar hasta que pueda leer algo.') : tx('Pick one for Keani to connect with you.', 'Elige una para que Keani la conecte contigo.')} onClick={() => setPicking(true)} chevron />
        </div>
      ) : (
      <section className={`p-card ${styles.progress}`} aria-label={tx(`${connected} of ${total} connected`, `${connected} de ${total} conectadas`)}>
        <ProgressRing done={connected} total={total} />
        <div className={styles.progressText}>
          <span className={styles.progressCount}>{tx(`${connected} of ${total} connected`, `${connected} de ${total} conectadas`)}</span>
          <span className="p-small">{next
            ? runs ? tx(`Next up: ${accountInfo(next.account).label}`, `Sigue: ${accountInfo(next.account).label}`) : tx('Keani connects the rest with you on your call.', 'Keani conecta las demás contigo en tu llamada.')
            : tx('All set. Jack has what he needs.', 'Todo listo. Jack tiene lo que necesita.')}</span>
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
            onAsk={runs || selfConnect(c.account) ? undefined : ask}
            self={selfConnect(c.account)}
            onDisconnect={setDisconnecting}
          />
        ))}
      </ul>

      {total > 0 && notListed.length > 0 && (
        <div className={`p-list ${styles.add}`}>
          <Row icon="plus" title={tx('Add another account', 'Agregar otra cuenta')} onClick={() => setPicking(true)} chevron />
        </div>
      )}

      <p className={styles.footnote}>
        <Icon name="shield" size={15} />
        {tx('You can also revoke Jack’s access from each account’s own settings, anytime.', 'También puedes quitarle el acceso a Jack desde la configuración de cada cuenta, cuando quieras.')}
      </p>

      {runs && <ConsentSheet account={connecting} onClose={closeConsent} onAllow={markConnected} />}

      <Sheet open={!!disconnecting} onClose={closeDisconnect} label={tx('Disconnect account', 'Desconectar cuenta')}>
        {lastDisconnect && <DisconnectBody info={lastDisconnect} onConfirm={disconnect} onCancel={closeDisconnect} />}
      </Sheet>

      <Sheet open={picking} onClose={closePicker} title={tx('Add an account', 'Agregar una cuenta')}>
        <p className="p-body-2">{runs ? tx('Pick one and I’ll walk you through it.', 'Elige una y te guío paso a paso.') : tx('Pick one. Keani connects it with you on your setup call.', 'Elige una. Keani la conecta contigo en tu llamada.')}</p>
        <div className={`p-list ${styles.pickList}`}>
          {notListed.map((a) => (
            <Row key={a.id} icon={a.icon} title={a.label} sub={!runs ? undefined : a.connect === 'oauth' ? tx('Sign in on their page', 'Entras en su página') : tx('A few quick steps', 'Unos pasos rápidos')} onClick={() => add(a)} chevron />
          ))}
        </div>
      </Sheet>
    </main>
  );
}

function AccountCard({ connection: stored, index, onConnect, onManualDone, onDisconnect, onAsk, self }: {
  connection: Connection;
  index: number;
  /** Set when the owner connects this one themself; the server's word on it beats the stored card. */
  self?: SelfConnect;
  /** Set for a real owner: the card asks Keani instead of pretending to sign in. */
  onAsk?: (info: AccountInfo) => void;
  onConnect: (info: AccountInfo) => void;
  onManualDone: (info: AccountInfo) => void;
  onDisconnect: (info: AccountInfo) => void;
}) {
  const { tx } = useLang();
  const info = accountInfo(stored.account);
  const connection: Connection = !self ? stored
    : self.status === 'connected' ? { ...stored, status: 'connected', scopes: stored.status === 'connected' ? stored.scopes : info.scopes }
      : { account: stored.account, status: 'todo', scopes: [] };
  const isOn = connection.status === 'connected';
  const steps = manualSteps(info.id);

  return (
    <li className={`p-card ${styles.card}`} data-status={connection.status} style={{ animationDelay: `${index * 60}ms` }}>
      <div className={styles.cardHead}>
        <span className={styles.cardIcon}><Icon name={info.icon} size={22} /></span>
        <span className={styles.cardName}>{info.label}</span>
        {isOn ? (
          <span className="p-badge p-badge--green"><Icon name="check" size={12} stroke={2.6} />{tx('Connected', 'Conectada')}</span>
        ) : self?.status === 'expired' ? (
          <span className="p-badge">{tx('Signed out', 'Sesión cerrada')}</span>
        ) : self?.status === 'missing' ? (
          <span className="p-badge">{tx('Needs a reconnect', 'Falta reconectar')}</span>
        ) : connection.status === 'revoked' ? (
          <span className="p-badge p-badge--quiet">{tx('Off', 'Apagada')}</span>
        ) : onAsk && connection.requestedAt ? (
          <span className="p-badge">{tx('With Keani', 'Con Keani')}</span>
        ) : (
          <span className="p-badge">{tx('To do', 'Pendiente')}</span>
        )}
      </div>

      {isOn ? (
        <>
          <ul className={styles.scopes}>
            {connection.scopes.map((scope) => (
              <li key={scope}><Icon name="check" size={15} stroke={2.2} />{scopeText(scope)}</li>
            ))}
          </ul>
          {self?.calendarMissing && (
            <div className={styles.cardFoot}>
              <span className="p-small">{tx('Jack can’t see your calendar yet, so he can’t offer open times. Reconnect and tick the calendar boxes.', 'Jack aún no ve tu calendario, así que no puede ofrecer horarios libres. Reconecta y marca las casillas del calendario.')}</span>
              <Button small onClick={self.onConnect} disabled={self.busy}>{tx('Reconnect', 'Reconectar')}</Button>
            </div>
          )}
          <div className={styles.cardFoot}>
            <span className="p-small">{connection.at ? tx(`Since ${shortDate(connection.at)}`, `Desde el ${shortDate(connection.at)}`) : tx('Connected', 'Conectada')}</span>
            {self && info.id === 'google-calendar'
              ? <span className="p-small">{tx('Goes with your Gmail sign-in', 'Va con tu sesión de Gmail')}</span>
              : <button type="button" className={styles.disconnect} onClick={() => { haptic(); onDisconnect(info); }}>{tx('Disconnect', 'Desconectar')}</button>}
          </div>
        </>
      ) : self ? (
        <div className={styles.cardFoot}>
          <span className="p-small">
            {self.status === 'expired'
              ? tx('Google signed Jack out. Reconnect so he can keep reading.', 'Google cerró la sesión de Jack. Reconecta para que siga leyendo.')
              : self.status === 'missing'
                ? tx('Gmail is connected, the calendar isn’t. Reconnect and tick the calendar boxes; Gmail keeps working.', 'Gmail está conectado, el calendario no. Reconecta y marca las casillas del calendario; Gmail sigue funcionando.')
                : tx('Sign in on Google’s page. Nothing sends without your OK.', 'Entras en la página de Google. Nada se envía sin tu OK.')}
          </span>
          <Button small onClick={self.onConnect} disabled={self.busy}>{self.status === 'todo' ? tx('Connect', 'Conectar') : tx('Reconnect', 'Reconectar')}</Button>
        </div>
      ) : onAsk ? (
        <div className={styles.cardFoot}>
          <span className="p-small">
            {connection.requestedAt
              ? tx('Keani has it. You’ll set it up together on your call.', 'Keani ya lo tiene. Lo conectan juntos en tu llamada.')
              : tx('Keani connects this with you on your setup call.', 'Keani la conecta contigo en tu llamada.')}
          </span>
          {!connection.requestedAt && <Button small onClick={() => onAsk(info)}>{tx('Ask Keani', 'Pedírselo a Keani')}</Button>}
        </div>
      ) : info.connect === 'oauth' ? (
        <div className={styles.cardFoot}>
          <span className="p-small">
            {connection.status === 'revoked'
              ? tx(`Disconnected${connection.at ? ` ${shortDate(connection.at)}` : ''}`, `Desconectada${connection.at ? ` el ${shortDate(connection.at)}` : ''}`)
              : tx('Takes about a minute', 'Toma como un minuto')}
          </span>
          <Button small onClick={() => onConnect(info)}>{connection.status === 'revoked' ? tx('Reconnect', 'Reconectar') : tx('Connect', 'Conectar')}</Button>
        </div>
      ) : (
        <>
          <ol className={styles.steps}>
            {(steps ?? info.scopes).map((step) => <li key={step}>{step}</li>)}
          </ol>
          <div className={styles.cardFoot}>
            <span className="p-small">{tx('No sign-in needed', 'No hace falta entrar')}</span>
            <Button small variant="secondary" icon="check" onClick={() => onManualDone(info)}>{tx('Mark as done', 'Marcar como listo')}</Button>
          </div>
        </>
      )}
    </li>
  );
}

function DisconnectBody({ info: held, onConfirm, onCancel }: { info: AccountInfo; onConfirm: () => void; onCancel: () => void }) {
  const { tx } = useLang();
  const info = accountInfo(held.id);
  const scopes = info.scopes.map((s) => s.charAt(0).toLowerCase() + s.slice(1));
  const loses = info.connect === 'oauth'
    ? tx(`I won’t be able to ${scopes.join(' or ')} anymore.`, `Ya no podré ${scopes.join(' ni ')}.`)
    : tx(`I’ll stop getting anything from ${info.label}.`, `Dejaré de recibir cosas de ${info.label}.`);
  return (
    <div className={styles.stage}>
      <span className={styles.warnMark}><Icon name="alert" size={26} /></span>
      <h2 className="p-sheet-title">{tx(`Disconnect ${info.label}?`, `¿Desconectar ${info.label}?`)}</h2>
      <p className="p-body-2">
        {loses} {tx(`Anything that needs ${info.label} waits until you reconnect.`, `Lo que necesite ${info.label} espera hasta que reconectes.`)}
      </p>
      <div className={styles.actions}>
        <Button variant="danger" block onClick={onConfirm}>{tx('Disconnect', 'Desconectar')}</Button>
        <Button variant="secondary" block onClick={onCancel}>{tx('Keep it connected', 'Dejarla conectada')}</Button>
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
