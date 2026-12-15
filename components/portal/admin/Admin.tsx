'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Icon } from '../Icon';
import { Button, PageHeader, Row, Section, useToast } from '../ui';
import { newId, nowIso, usePortal } from '@/lib/portal/store';
import { localeOf, useLang } from '@/lib/portal/lang';
import { accountInfo, taskInfo } from '@/lib/portal/catalog';
import { accountStatuses, approvePlan, awaitsPlanReview, canOpenAdmin, isPlanApproved } from '@/lib/portal/admin';
import type { HistoryEvent } from '@/lib/portal/types';
import { AdminTasks } from './AdminTasks';
import { AdminRequests } from './AdminRequests';
import s from './Admin.module.css';

const dateLabel = (iso: string) =>
  new Date(iso).toLocaleDateString(localeOf(), { month: 'short', day: 'numeric' }) + ', ' +
  new Date(iso).toLocaleTimeString(localeOf(), { hour: 'numeric', minute: '2-digit' });

/** Keani's view of the client on this phone. Not linked from any client screen. */
export function Admin() {
  const { state } = usePortal();
  const router = useRouter();
  // The portal renders only in the browser (the store has no server copy), so location is there on first render.
  const [allowed] = useState(() =>
    canOpenAdmin({ demo: Boolean(state.demo), production: process.env.NODE_ENV === 'production', adminParam: new URLSearchParams(location.search).has('admin') }),
  );
  useEffect(() => {
    if (!allowed) router.replace('/portal');
  }, [allowed, router]);
  if (!allowed) return <div className="p-boot" aria-hidden="true" />;
  return <AdminView />;
}

function AdminView() {
  const { state } = usePortal();
  const { tx } = useLang();
  const user = state.user;
  const accounts = accountStatuses(state);
  const connected = accounts.filter((a) => a.status === 'connected').length;

  return (
    <main className="p-screen">
      <Link href="/portal" className="p-back">
        <Icon name="arrowLeft" size={18} />{tx('Their home', 'Su inicio')}
      </Link>
      <PageHeader
        eyebrow={tx('Keani’s view', 'Vista de Keani')}
        title={user?.business || user?.firstName || tx('No client yet', 'Todavía no hay cliente')}
        sub={user?.email}
      />

      {user && (
        <>
          <PlanReview />
          <AdminTasks />
          <Section title={tx('Accounts', 'Cuentas')} action={accounts.length > 0 && <span className={s.count}>{tx(`${connected} of ${accounts.length} connected`, `${connected} de ${accounts.length} conectadas`)}</span>}>
            {accounts.length === 0 ? (
              <p className={s.quiet}>{tx('They haven’t picked any accounts.', 'No han elegido cuentas.')}</p>
            ) : (
              <div className="p-list">
                {accounts.map(({ account, status }) => (
                  <Row
                    key={account}
                    icon={accountInfo(account).icon}
                    title={accountInfo(account).label}
                    end={
                      <span className={`p-badge ${status === 'connected' ? 'p-badge--green' : status === 'revoked' ? 'p-badge--red' : 'p-badge--quiet'}`}>
                        {status === 'connected' ? tx('Connected', 'Conectada') : status === 'revoked' ? tx('Cut off', 'Desconectada') : tx('Not yet', 'Todavía no')}
                      </span>
                    }
                  />
                ))}
              </div>
            )}
          </Section>
          <AdminRequests />
          <History events={state.history} client={user.firstName} />
        </>
      )}
    </main>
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
