'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/portal/Icon';
import { Button, haptic, timeLabel, useToast } from '@/components/portal/ui';
import { usePortal } from '@/lib/portal/store';
import type { Lead } from '@/lib/portal/types';
import { atClock, capInfo, dayWord, isDue, statusLabel, useLeadActions, visibleLeads } from './leadLogic';
import { tr, useLang } from '@/lib/portal/lang';
import { LeadCard, StatusPill } from './LeadBits';
import { CallView } from './CallView';
import { FindFlow } from './FindFlow';
import { Board } from './Board';
import s from './leads.module.css';

type View = 'today' | 'board' | 'find';

const titleOf = (view: View) =>
  view === 'today' ? tr('Who to call today', 'A quién llamar hoy')
  : view === 'board' ? tr('Your leads', 'Tus clientes nuevos')
  : tr('Find me customers', 'Búscame clientes');
const FLICK_MS = 420;

function upcomingLine(lead: Lead) {
  if (lead.status === 'walkthrough' && lead.callBackOn) return tr('Walkthrough ', 'Visita ') + `${dayWord(lead.callBackOn)} ${atClock(lead.callBackOn)}`;
  if ((lead.status === 'voicemail' || lead.status === 'no-answer') && lead.callBackOn) return tr('Call back ', 'Llamar de nuevo ') + dayWord(lead.callBackOn);
  if (lead.status === 'new') return lead.why;
  return `${statusLabel(lead.status)} ${lead.statusAt ? timeLabel(lead.statusAt) : ''}`.trim();
}

export function Leads() {
  const { state } = usePortal();
  const { setStatus, draftEmail, restore } = useLeadActions();
  const toast = useToast();
  const { tx } = useLang();
  const [view, setView] = useState<View>('today');
  const [open, setOpen] = useState<{ id: string; picker: boolean } | null>(null);
  const [flicking, setFlicking] = useState<string[]>([]);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const cap = capInfo(state);
  const leads = visibleLeads(state);
  const due = leads.filter(isDue);
  const fresh = leads.filter((l) => l.status === 'new').sort((a, b) => a.distanceMi - b.distanceMi);
  const coming = leads
    .filter((l) => !isDue(l) && ['voicemail', 'no-answer', 'called', 'walkthrough', 'booked'].includes(l.status))
    .sort((a, b) => (a.callBackOn ?? '9').localeCompare(b.callBackOn ?? '9'));
  const openLead = open && state.desk.leads.find((l) => l.id === open.id);

  const openCall = (lead: Lead, picker = false) => setOpen({ id: lead.id, picker });
  const email = (lead: Lead) => {
    draftEmail(lead);
    toast(tx('Email is in Needs you for your OK.', 'El correo está en Te necesita, esperando tu OK.'));
  };

  const notInterested = (lead: Lead) => {
    setFlicking((ids) => [...ids, lead.id]);
    timers.current.push(setTimeout(() => {
      const result = setStatus(lead, 'not-interested');
      setFlicking((ids) => ids.filter((id) => id !== lead.id));
      toast(`${result.line}.`, { label: tx('Undo', 'Deshacer'), run: () => restore(result.before) });
    }, FLICK_MS));
  };

  const cardProps = (lead: Lead, i: number) => ({
    lead,
    index: i,
    flicking: flicking.includes(lead.id),
    onOpen: () => openCall(lead),
    onCall: () => openCall(lead, true),
    onEmail: () => email(lead),
  });

  return (
    <main className={`p-screen ${s.screen}`}>
      {view === 'find' ? (
        <button type="button" className="p-back" onClick={() => { haptic(); setView('today'); }}>
          <Icon name="arrowLeft" size={18} />{tx('Leads', 'Clientes nuevos')}
        </button>
      ) : (
        <Link href="/portal/desk" className="p-back" onClick={() => haptic()}>
          <Icon name="arrowLeft" size={18} />{tx('Desk', 'Escritorio')}
        </Link>
      )}

      <header className="p-page-header">
        <span className="p-eyebrow">{tx('Leads', 'Clientes nuevos')}</span>
        <h1 className="p-title">{titleOf(view)}</h1>
        <p className={s.capLine}>
          <strong>{tx(`${cap.left} of ${cap.week}`, `${cap.left} de ${cap.week}`)}</strong>{' '}
          {tx('new leads left this week', 'clientes nuevos te quedan esta semana')}
          {cap.left > 0 ? tx(`, ${cap.perMorning} more each morning`, `, ${cap.perMorning} más cada mañana`) : ''}
        </p>
      </header>

      {view !== 'find' && (
        <div className={s.toolbar}>
          <div className={s.segment} data-view={view} role="group" aria-label={tx('View', 'Vista')}>
            <span className={s.segmentThumb} />
            <button type="button" aria-pressed={view === 'today'} onClick={() => { haptic(); setView('today'); }}>{tx('Today', 'Hoy')}</button>
            <button type="button" aria-pressed={view === 'board'} onClick={() => { haptic(); setView('board'); }}>{tx('Board', 'Tablero')}</button>
          </div>
          {cap.left > 0 && (
            <button type="button" className={s.findBtn} onClick={() => { haptic(); setView('find'); }}>
              <Icon name="search" size={17} />{tx('Find more', 'Buscar más')}
            </button>
          )}
        </div>
      )}

      {view === 'today' && (
        <>
          {due.length > 0 && (
            <>
              <div className={s.sectionHead}><h2 className={s.sectionTitle}>{tx('Call back today', 'Volver a llamar hoy')}</h2><span className={s.sectionCount}>{due.length}</span></div>
              <div className={s.stack}>{due.map((lead, i) => <LeadCard key={lead.id} {...cardProps(lead, i)} />)}</div>
            </>
          )}

          {fresh.length > 0 && (
            <>
              <div className={s.sectionHead}><h2 className={s.sectionTitle}>{tx('Ready to call', 'Listos para llamar')}</h2><span className={s.sectionCount}>{fresh.length}</span></div>
              <div className={s.stack}>{fresh.map((lead, i) => <LeadCard key={lead.id} {...cardProps(lead, i + due.length)} />)}</div>
            </>
          )}

          {due.length === 0 && fresh.length === 0 && (
            <div className={s.empty}>
              <span className={s.emptyMark}><Icon name="check" size={26} /></span>
              <p className={s.emptyTitle}>{leads.length ? tx('Your list is done for today', 'Tu lista de hoy está lista') : tx('No one to call yet', 'Todavía no hay a quién llamar')}</p>
              <p>
                {leads.length
                  ? (cap.left > 0 ? tx('Want me to find a few more?', '¿Quieres que busque unos más?') : tx('Fresh ones land next week.', 'Los nuevos llegan la semana que viene.'))
                  : tx('Ask me to find a few now, or the first batch lands tomorrow morning.', 'Pídeme que busque unos ahora, o el primer grupo llega mañana temprano.')}
              </p>
              {cap.left > 0 && <Button icon="search" onClick={() => setView('find')}>{tx('Find me customers', 'Búscame clientes')}</Button>}
            </div>
          )}

          {coming.length > 0 && (
            <>
              <div className={s.sectionHead}><h2 className={s.sectionTitle}>{tx('Coming up', 'Próximos')}</h2><span className={s.sectionCount}>{coming.length}</span></div>
              <div className={s.upcoming}>
                {coming.map((lead) => (
                  <button key={lead.id} type="button" className={s.upRow} onClick={() => { haptic(); openCall(lead); }}>
                    <span className={s.upMain}>
                      <span className={s.upTitle}>{lead.business}</span>
                      <span className={s.upSub}>{upcomingLine(lead)}</span>
                    </span>
                    <StatusPill lead={lead} />
                  </button>
                ))}
              </div>
            </>
          )}

          {cap.left === 0 && cap.plan === 'jack' && <p className={s.softLine}>{tx(`That’s this week’s ${cap.week}. Jacques finds more: 75 a week.`, `Esos son los ${cap.week} de esta semana. Jacques encuentra más: 75 por semana.`)}</p>}
        </>
      )}

      {view === 'board' && <Board leads={leads} onOpen={(lead) => openCall(lead)} />}

      {view === 'find' && <FindFlow onDone={() => setView('today')} onOpen={(lead) => openCall(lead)} onCall={(lead) => openCall(lead, true)} onEmail={email} />}

      {openLead && (
        <CallView
          key={openLead.id}
          lead={openLead}
          startWithPicker={open.picker}
          onClose={() => setOpen(null)}
          onNotInterested={notInterested}
        />
      )}
    </main>
  );
}
