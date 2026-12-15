'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Icon } from '../Icon';
import { Button, PageHeader, Row, Section, useToast } from '../ui';
import { newId, nowIso, PortalScope, usePortal } from '@/lib/portal/store';
import { isPortalAdmin, listClientPortals, saveClientPortal, type ClientPortal } from '@/lib/portal/adminCloud';
import { localeOf, useLang } from '@/lib/portal/lang';
import { accountInfo, taskInfo } from '@/lib/portal/catalog';
import { accountStatuses, approvePlan, awaitsPlanReview, canOpenAdmin, isPlanApproved } from '@/lib/portal/admin';
import type { AccountId, HistoryEvent, PortalState } from '@/lib/portal/types';
import { keaniSetConnected, markTicketHandled } from '@/lib/portal/access';
import { AdminTasks } from './AdminTasks';
import { AdminRequests } from './AdminRequests';
import s from './Admin.module.css';

const dateLabel = (iso: string) =>
  new Date(iso).toLocaleDateString(localeOf(), { month: 'short', day: 'numeric' }) + ', ' +
  new Date(iso).toLocaleTimeString(localeOf(), { hour: 'numeric', minute: '2-digit' });

/**
 * Keani's view of a client. Signed in as an admin (Supabase portal_admins), it lists every real owner and
 * saves to their portal on the server. The sample business, or `?admin` locally, shows this phone's own data.
 * Not linked from any client screen.
 */
export function Admin() {
  const { state } = usePortal();
  const router = useRouter();
  // The portal renders only in the browser (the store has no server copy), so location is there on first render.
  const [thisPhone] = useState(() =>
    canOpenAdmin({ demo: Boolean(state.demo), production: process.env.NODE_ENV === 'production', adminParam: new URLSearchParams(location.search).has('admin') }),
  );
  const [admin, setAdmin] = useState<boolean | null>(null);
  useEffect(() => {
    if (thisPhone) return;
    let live = true;
    isPortalAdmin().then((yes) => live && setAdmin(yes), () => live && setAdmin(false));
    return () => { live = false; };
  }, [thisPhone]);
  useEffect(() => {
    if (admin === false) router.replace('/portal');
  }, [admin, router]);
  if (thisPhone) return <AdminView />;
  if (admin) return <Clients />;
  return <div className="p-boot" aria-hidden="true" />;
}

const clientName = (st: PortalState) => st.user?.business || st.user?.firstName || st.user?.email || '';

function Clients() {
  const { tx } = useLang();
  const toast = useToast();
  const [clients, setClients] = useState<ClientPortal[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(() => {
    listClientPortals().then((list) => { setClients(list); setFailed(false); }, () => setFailed(true));
  }, []);
  useEffect(load, [load]);

  const put = useCallback((userId: string, change: (client: ClientPortal) => Partial<ClientPortal>) =>
    setClients((list) => list?.map((c) => (c.userId === userId ? { ...c, ...change(c) } : c)) ?? list), []);

  // Shows the change at once, then saves it on the server against the newest copy of their portal.
  const update = useCallback((change: (st: PortalState) => PortalState) => {
    if (!openId) return;
    put(openId, (c) => ({ state: change(c.state) }));
    saveClientPortal(openId, change).then(
      (row) => put(openId, () => row),
      () => {
        toast(tx('Didn’t save. Check the connection and try again.', 'No se guardó. Revisa la conexión e inténtalo otra vez.'));
        load();
      },
    );
  }, [openId, put, toast, tx, load]);

  const open = clients?.find((c) => c.userId === openId);
  if (open) {
    return (
      <PortalScope state={open.state} update={update}>
        <AdminView onBack={() => { setOpenId(null); load(); }} />
      </PortalScope>
    );
  }

  return (
    <main className="p-screen">
      <Link href="/portal" className="p-back">
        <Icon name="arrowLeft" size={18} />{tx('Your home', 'Tu inicio')}
      </Link>
      <PageHeader eyebrow={tx('Keani’s view', 'Vista de Keani')} title={tx('Clients', 'Clientes')} />
      {failed ? (
        <p className={s.quiet}>{tx('Couldn’t load clients. Check the connection.', 'No se pudieron cargar los clientes. Revisa la conexión.')}</p>
      ) : !clients ? (
        <p className={s.quiet}>{tx('Loading…', 'Cargando…')}</p>
      ) : clients.length === 0 ? (
        <p className={s.quiet}>{tx('No one has signed up yet.', 'Todavía no se ha registrado nadie.')}</p>
      ) : (
        <div className="p-list">
          {clients.map((c) => (
            <Row
              key={c.userId}
              title={clientName(c.state) || tx('No name yet', 'Sin nombre todavía')}
              sub={c.state.user?.email}
              chevron
              onClick={() => setOpenId(c.userId)}
              end={
                awaitsPlanReview(c.state) ? <span className="p-badge">{tx('Needs review', 'Por revisar')}</span>
                  : !c.state.onboarding.done ? <span className="p-badge p-badge--quiet">{tx('Setting up', 'Configurando')}</span>
                  : <span className="p-badge p-badge--green">{tx('Approved', 'Aprobado')}</span>
              }
            />
          ))}
        </div>
      )}
    </main>
  );
}

function AdminView({ onBack }: { onBack?: () => void }) {
  const { state } = usePortal();
  const { tx } = useLang();
  const user = state.user;

  return (
    <main className="p-screen">
      {onBack ? (
        <button type="button" className="p-back" onClick={onBack}>
          <Icon name="arrowLeft" size={18} />{tx('All clients', 'Todos los clientes')}
        </button>
      ) : (
        <Link href="/portal" className="p-back">
          <Icon name="arrowLeft" size={18} />{tx('Their home', 'Su inicio')}
        </Link>
      )}
      <PageHeader
        eyebrow={tx('Keani’s view', 'Vista de Keani')}
        title={user?.business || user?.firstName || tx('No client yet', 'Todavía no hay cliente')}
        sub={user?.email}
      />

      {user && (
        <>
          <PlanReview />
          <AdminTasks />
          <AdminSupport />
          <AdminAccounts />
          <AdminRequests />
          <History events={state.history} client={user.firstName} />
        </>
      )}
    </main>
  );
}

// Real accounts only show connected once Keani marks them here, after setting them up with the owner.
function AdminAccounts() {
  const { state, update } = usePortal();
  const toast = useToast();
  const { tx } = useLang();
  const accounts = accountStatuses(state);
  const connected = accounts.filter((a) => a.status === 'connected').length;
  const mark = (account: AccountId, on: boolean) => {
    const info = accountInfo(account);
    update((st) => keaniSetConnected(st, account, on, info.scopes, nowIso()));
    toast(on ? tx(`${info.label} marked connected`, `${info.label} marcada como conectada`) : tx(`${info.label} back to not yet`, `${info.label} regresó a todavía no`));
  };
  return (
    <Section title={tx('Accounts', 'Cuentas')} action={accounts.length > 0 && <span className={s.count}>{tx(`${connected} of ${accounts.length} connected`, `${connected} de ${accounts.length} conectadas`)}</span>}>
      {accounts.length === 0 ? (
        <p className={s.quiet}>{tx('They haven’t picked any accounts.', 'No han elegido cuentas.')}</p>
      ) : (
        <div className="p-list">
          {accounts.map(({ account, status, requestedAt }) => (
            <Row
              key={account}
              icon={accountInfo(account).icon}
              title={accountInfo(account).label}
              sub={status === 'connected' ? tx('Connected', 'Conectada') : status === 'revoked' ? tx('They cut it off', 'La desconectaron') : requestedAt ? tx(`Asked you ${dateLabel(requestedAt)}`, `Te lo pidió ${dateLabel(requestedAt)}`) : tx('Not yet', 'Todavía no')}
              end={
                <Button small variant={status === 'connected' ? 'ghost' : 'secondary'} onClick={() => mark(account, status !== 'connected')}>
                  {status === 'connected' ? tx('Undo', 'Deshacer') : tx('Mark connected', 'Marcar conectada')}
                </Button>
              }
            />
          ))}
        </div>
      )}
    </Section>
  );
}

// What they sent from the Help sheet. Nothing reaches Keani any other way yet, so it lives at the top.
function AdminSupport() {
  const { state, update } = usePortal();
  const { tx } = useLang();
  const open = state.support.filter((t) => t.status !== 'handled');
  if (state.support.length === 0) return null;
  return (
    <Section title={tx('Messages', 'Mensajes')} action={<span className={s.count}>{tx(`${open.length} open`, `${open.length} pendientes`)}</span>}>
      {open.length === 0 ? (
        <p className={s.quiet}>{tx('All answered.', 'Todo contestado.')}</p>
      ) : (
        <div className="p-list">
          {open.map((t) => (
            <Row
              key={t.id}
              icon={t.urgent ? 'alert' : 'chat'}
              title={t.text}
              sub={`${t.urgent ? tx('Urgent · ', 'Urgente · ') : ''}${dateLabel(t.at)}`}
              end={<Button small variant="secondary" onClick={() => update((st) => markTicketHandled(st, t.id))}>{tx('Handled', 'Resuelto')}</Button>}
            />
          ))}
        </div>
      )}
    </Section>
  );
}

function PlanReview() {
  const { state, update } = usePortal();
  const toast = useToast();
  const { tx, locale } = useLang();
  const { onboarding: ob, plan, user } = state;

  if (!ob.done) {
    return (
      <Section title={tx('Plan', 'Plan')}>
        <p className={s.quiet}>{tx('Still answering the setup questions.', 'Todavía responde las preguntas.')}</p>
      </Section>
    );
  }

  const approved = isPlanApproved(state);
  const cycle = { monthly: tx('monthly', 'mensual'), quarterly: tx('quarterly', 'trimestral'), yearly: tx('yearly', 'anual') };
  const goal = { money: tx('More money', 'Más dinero'), time: tx('More time', 'Más tiempo'), both: tx('Both', 'Las dos') };
  const calls = { none: tx('Hardly any', 'Casi ninguna'), some: tx('A few a day', 'Unas cuantas al día'), busy: tx('Busy', 'Muchas'), packed: tx('Packed', 'Sin parar') };
  const morning = new Date(`2000-01-01T${ob.morningAt}:00`).toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
  const kinds = user?.kinds?.join(', ') || user?.kind;

  const answers: [string, string | undefined][] = [
    [tx('Wants', 'Quiere'), ob.goal && goal[ob.goal]],
    [tx('Kind of work', 'Tipo de trabajo'), kinds],
    [tx('Sells', 'Vende'), user?.sells],
    [tx('Jack’s jobs', 'Tareas de Jack'), ob.tasks.map((t) => taskInfo(t).label).join(', ')],
    [tx('Accounts', 'Cuentas'), ob.accounts.map((a) => accountInfo(a).label).join(', ')],
    [tx('Calls a day', 'Llamadas al día'), ob.callsPerDay && calls[ob.callsPerDay]],
    [tx('Morning check-in', 'Resumen de la mañana'), morning],
    [tx('Signed', 'Firmó'), ob.signedName && `${ob.signedName}${ob.signedAt ? ` · ${dateLabel(ob.signedAt)}` : ''}`],
    [tx('Reach them at', 'Contacto'), state.planRequest?.contact],
  ];

  const approve = () => {
    update((st) => approvePlan(st, { id: newId, at: nowIso() }));
    toast(tx('Approved. Their home switches to Jack’s work.', 'Aprobado. Su inicio pasa al trabajo de Jack.'));
  };

  return (
    <Section title={tx('Plan', 'Plan')}>
      <div className={`p-card ${s.card}`}>
        <div className={s.planHead}>
          <span className={s.planName}>
            {plan ? `${plan.id === 'jack' ? 'Jack' : 'Jacques'}, ${cycle[plan.cycle]}` : tx('No plan picked', 'Sin plan')}
            {user?.founding ? ` · ${tx(`Founding #${user.founding}`, `Fundador #${user.founding}`)}` : ''}
          </span>
          {approved
            ? <span className="p-badge p-badge--green">{tx('Approved', 'Aprobado')}</span>
            : <span className="p-badge">{tx('Needs review', 'Por revisar')}</span>}
        </div>
        <dl className={s.answers}>
          {answers.filter(([, value]) => value).map(([label, value]) => (
            <div key={label} className={s.answer}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        {awaitsPlanReview(state) && <Button block icon="check" onClick={approve}>{tx('Approve plan', 'Aprobar plan')}</Button>}
        {state.planApprovedAt && <p className={s.eventMeta}>{tx(`Approved ${dateLabel(state.planApprovedAt)}`, `Aprobado ${dateLabel(state.planApprovedAt)}`)}</p>}
      </div>
    </Section>
  );
}

function History({ events, client }: { events: HistoryEvent[]; client: string }) {
  const { tx, txt } = useLang();
  const name = (who: HistoryEvent['who']) => (who === 'you' ? client || tx('Client', 'Cliente') : who);
  const newestFirst = [...events].sort((a, b) => b.at.localeCompare(a.at));

  return (
    <Section title={tx('History', 'Historial')}>
      {newestFirst.length === 0 ? (
        <p className={s.quiet}>{tx('Nothing yet.', 'Nada todavía.')}</p>
      ) : (
        <ul className="p-list">
          {newestFirst.map((event) => (
            <li key={event.id} className={s.event}>
              <span className={s.avatar} data-who={event.who} aria-hidden="true">{name(event.who)[0]}</span>
              <div>
                <p className={s.eventText}>{txt(event.text)}</p>
                <p className={s.eventMeta}>{name(event.who)} · {dateLabel(event.at)}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
