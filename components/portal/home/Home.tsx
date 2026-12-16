'use client';

import type { CSSProperties } from 'react';
import Link from 'next/link';
import { usePortal } from '@/lib/portal/store';
import { tr, useLang } from '@/lib/portal/lang';
import { isPlanApproved } from '@/lib/portal/admin';
import { canOpen, jackRuns, jackWorksFor } from '@/lib/portal/access';
import { useJackWork } from '@/lib/portal/jackWork';
import { Icon } from '../Icon';
import { Button, Row, Section, useToast } from '../ui';
import { LiveNeedsYou } from './LiveNeedsYou';
import { NeedsYou } from './NeedsYou';
import { PauseCard } from './PauseCard';
import { Timeline } from './Timeline';
import { HomeScoreboard } from '../desk/money/HomeScoreboard';
import { MissedCalls } from '../desk/calls/MissedCalls';
import { NotifyPrompt } from '../signin/NotifyPrompt';
import styles from './Home.module.css';

const greeting = (hour: number) => (hour < 5 || hour >= 17 ? tr('Good evening', 'Buenas noches') : hour < 12 ? tr('Good morning', 'Buenos días') : tr('Good afternoon', 'Buenas tardes'));
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const rise = (i: number) => ({ '--i': i }) as CSSProperties;

export function Home() {
  const { state, setPaused } = usePortal();
  const toast = useToast();
  const { tx } = useLang();
  const work = useJackWork(!state.demo);
  const now = new Date();
  const today = now.toDateString();

  const waiting = state.drafts.filter((d) => d.status === 'waiting').length + state.desk.missedCalls.filter((c) => !c.textedBack).length;
  const todays = state.activity
    .filter((a) => new Date(a.at).toDateString() === today)
    .sort((a, b) => b.at.localeCompare(a.at));
  const handled = todays.filter((a) => a.kind !== 'paused' && a.kind !== 'system').length;
  const fromKeani = state.checklist.filter((t) => !t.done);

  const needs = waiting === 0
    ? tx('Nothing needs you right now.', 'Nada te necesita ahora mismo.')
    : tx(`${plural(waiting, 'thing needs', 'things need')} you.`, `${plural(waiting, 'cosa te necesita', 'cosas te necesitan')}.`);
  const did = handled > 0
    ? tx(` Jack did ${handled} ${handled === 1 ? 'thing' : 'things'} today.`, ` Jack hizo ${plural(handled, 'cosa', 'cosas')} hoy.`) +
      (state.level === 1 ? tx(' Nothing went out without you.', ' No salió nada sin ti.') : '')
    : '';
  const name = state.user?.firstName;

  // Jack only runs on the sample business for now (access.ts), so a real owner's home is their setup: what
  // they've done, what Keani is doing, and the free tools. Nothing here claims work Jack didn't do.
  if (!jackRuns(state)) {
    const approved = isPlanApproved(state);
    const picked = state.connections.length;
    const liveWaiting = work.items.filter((i) => i.status === 'waiting').length;
    const asked = state.connections.filter((c) => c.requestedAt || c.status === 'connected').length;
    const kept = state.desk.customers.filter((c) => c.kept === true).length;
    return (
      <main className={`p-screen ${styles.home}`}>
        <header className={`p-page-header ${styles.rise}`} style={rise(0)}>
          <h1 className="p-title">{greeting(now.getHours())}{name ? `, ${name}` : ''}</h1>
          <p className="p-body-2">
            {jackWorksFor(state, work.live)
              ? liveWaiting === 0 ? tx('Nothing needs you right now.', 'Nada te necesita ahora mismo.') : tx(`${plural(liveWaiting, 'thing needs', 'things need')} you.`, `${plural(liveWaiting, 'cosa te necesita', 'cosas te necesitan')}.`)
              : approved ? tx('Keani approved your plan.', 'Keani aprobó tu plan.') : tx('Keani is setting you up.', 'Keani te está preparando.')}
          </p>
        </header>
        <p className={`${styles.sample} ${styles.rise}`} style={rise(1)} role="note">
          {jackWorksFor(state, work.live)
            ? tx('Jack is working in your email. Anything he writes waits here for your OK.', 'Jack está trabajando en tu correo. Todo lo que escribe espera aquí tu OK.')
            : approved
            ? tx('Next, Keani connects your accounts with you on a setup call. Jack starts after that.', 'Ahora Keani conecta tus cuentas contigo en una llamada. Jack empieza después.')
            : state.onboarding.done
              ? tx('Your plan is with Keani, who’ll reach out within a day. The free tools are yours to use meanwhile.', 'Keani tiene tu plan y te contacta en menos de un día. Mientras, las herramientas gratis son tuyas.')
              : tx('A few quick questions tell Keani what you need Jack for.', 'Unas preguntas rápidas le dicen a Keani para qué necesitas a Jack.')}
        </p>
        {jackWorksFor(state, work.live) && (
          <div className={styles.rise} style={rise(2)}>
            <Section title={tx('Needs you', 'Te necesita')}>
              <LiveNeedsYou items={work.items} act={work.act} />
            </Section>
          </div>
        )}
        <div className={`p-list ${styles.rise}`} style={rise(2)}>
          {!state.onboarding.done && <Row title={tx('Answer the setup questions', 'Responde las preguntas')} chevron href="/portal/welcome" />}
          {canOpen('/portal/desk/regulars', state) && (
            <Row
              icon="users"
              title={tx('Your people', 'Tu gente')}
              sub={kept > 0 ? tx(`${plural(kept, 'person', 'people')} kept from your Gmail`, `${plural(kept, 'persona guardada', 'personas guardadas')} de tu Gmail`) : tx('Sort who’s in your Gmail', 'Ordena quién está en tu Gmail')}
              chevron
              href="/portal/desk/regulars"
            />
          )}
          {approved && (
            <Row
              icon="plug"
              title={tx('Your accounts', 'Tus cuentas')}
              sub={picked ? tx(`${asked} of ${picked} sent to Keani`, `${asked} de ${picked} enviadas a Keani`) : tx('Pick the ones Keani connects', 'Elige las que Keani conecta')}
              chevron
              href="/portal/connect"
            />
          )}
          {fromKeani.length > 0 && (
            <Row
              icon="user"
              title={tx(plural(fromKeani.length, 'thing from Keani', 'things from Keani'), plural(fromKeani.length, 'cosa de Keani', 'cosas de Keani'))}
              sub={fromKeani[0].title}
              chevron
              href="/portal/account"
            />
          )}
          <Row title={tx('Use the free tools', 'Usa las herramientas gratis')} chevron href="/portal/desk" />
        </div>
      </main>
    );
  }

  return (
    <main className={`p-screen ${styles.home}`}>
      <header className={`p-page-header ${styles.rise}`} style={rise(0)}>
        <h1 className="p-title">{greeting(now.getHours())}{name ? `, ${name}` : ''}</h1>
        <p className="p-body-2">{needs}{did}</p>
      </header>

      {state.planRequest && (
        <p className={`${styles.sample} ${styles.rise}`} style={rise(0)} role="note">
          <b>{tx('This is a sample desk.', 'Este es un escritorio de muestra.')}</b>{' '}
          {tx(`Bright Paws is made up. Your plan is with Keani, who’ll reach out at ${state.planRequest.contact} within a day.`, `Bright Paws es inventado. Keani tiene tu plan y te contacta en ${state.planRequest.contact} en menos de un día.`)}{' '}
          <Link href="/portal/desk/replies" className={styles.sampleLink}>{tx('The free reply helper is yours to use now.', 'El ayudante de respuestas gratis ya es tuyo para usarlo.')}</Link>
        </p>
      )}

      {state.paused && (
        <div className={styles.paused} role="status">
          <span className={styles.pausedIcon}><Icon name="pause" size={20} stroke={2.2} /></span>
          <p className={styles.pausedText}>{tx('Jack is paused. Nothing goes out until you resume.', 'Jack está en pausa. No sale nada hasta que lo reanudes.')}</p>
          <Button small icon="play" onClick={() => { setPaused(false); toast(tx('Jack is back to work.', 'Jack volvió al trabajo.')); }}>{tx('Resume', 'Reanudar')}</Button>
        </div>
      )}

      <div className={styles.rise} style={rise(1)}>
        <Section title={tx('Needs you', 'Te necesita')}>
          <MissedCalls />
          <NeedsYou />
        </Section>
      </div>

      <div className={styles.rise} style={rise(2)}>
        <HomeScoreboard />
      </div>

      {fromKeani.length > 0 && (
        <div className={`p-list ${styles.keani} ${styles.rise}`} style={rise(2)}>
          <Row
            icon="user"
            title={tx(plural(fromKeani.length, 'thing from Keani', 'things from Keani'), plural(fromKeani.length, 'cosa de Keani', 'cosas de Keani'))}
            sub={fromKeani[0].title}
            href="/portal/account"
          />
        </div>
      )}

      <div className={styles.rise} style={rise(3)}>
        <Section title={tx('What Jack did today', 'Lo que hizo Jack hoy')}>
          <Timeline items={todays} />
        </Section>
      </div>

      <div className={`${styles.pause} ${styles.rise}`} style={rise(4)}>
        <PauseCard />
      </div>

      <div className={`${styles.setup} ${styles.rise}`} style={rise(5)}>
        <NotifyPrompt />
      </div>
    </main>
  );
}
