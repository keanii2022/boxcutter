'use client';

import type { CSSProperties } from 'react';
import Link from 'next/link';
import { usePortal } from '@/lib/portal/store';
import { Icon } from '../Icon';
import { Button, Row, Section, useToast } from '../ui';
import { NeedsYou } from './NeedsYou';
import { PauseCard } from './PauseCard';
import { Timeline } from './Timeline';
import { HomeScoreboard } from '../desk/money/HomeScoreboard';
import { MissedCalls } from '../desk/calls/MissedCalls';
import { InstallPrompt } from '../signin/InstallPrompt';
import { NotifyPrompt } from '../signin/NotifyPrompt';
import styles from './Home.module.css';

const greeting = (hour: number) => (hour < 5 ? 'Good evening' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening');
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const rise = (i: number) => ({ '--i': i }) as CSSProperties;

export function Home() {
  const { state, setPaused } = usePortal();
  const toast = useToast();
  const now = new Date();
  const today = now.toDateString();

  const waiting = state.drafts.filter((d) => d.status === 'waiting').length + state.desk.missedCalls.filter((c) => !c.textedBack).length;
  const todays = state.activity
    .filter((a) => new Date(a.at).toDateString() === today)
    .sort((a, b) => b.at.localeCompare(a.at));
  const handled = todays.filter((a) => a.kind !== 'paused' && a.kind !== 'system').length;
  const fromKeani = state.checklist.filter((t) => !t.done);

  const needs = waiting === 0 ? 'Nothing needs you right now.' : `${plural(waiting, 'thing needs', 'things need')} you.`;
  const did = handled > 0 ? ` Jack did ${handled} ${handled === 1 ? 'thing' : 'things'} today.${state.level === 1 ? ' Nothing went out without you.' : ''}` : '';
  const name = state.user?.firstName;

  return (
    <main className={`p-screen ${styles.home}`}>
      <header className={`p-page-header ${styles.rise}`} style={rise(0)}>
        <h1 className="p-title">{greeting(now.getHours())}{name ? `, ${name}` : ''}</h1>
        <p className="p-body-2">{needs}{did}</p>
      </header>

      {state.planRequest && (
        <p className={`${styles.sample} ${styles.rise}`} style={rise(0)} role="note">
          <b>This is a sample desk.</b> Bright Paws is made up. Your plan is with Keani, who’ll reach out at {state.planRequest.contact} within a day.{' '}
          <Link href="/portal/desk/replies" className={styles.sampleLink}>The free reply helper is yours to use now.</Link>
        </p>
      )}

      {state.paused && (
        <div className={styles.paused} role="status">
          <span className={styles.pausedIcon}><Icon name="pause" size={20} stroke={2.2} /></span>
          <p className={styles.pausedText}>Jack is paused. Nothing goes out until you resume.</p>
          <Button small icon="play" onClick={() => { setPaused(false); toast('Jack is back to work.'); }}>Resume</Button>
        </div>
      )}

      <div className={styles.rise} style={rise(1)}>
        <Section title="Needs you">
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
            title={plural(fromKeani.length, 'thing from Keani', 'things from Keani')}
            sub={fromKeani[0].title}
            href="/portal/account"
          />
        </div>
      )}

      <div className={styles.rise} style={rise(3)}>
        <Section title="What Jack did today">
          <Timeline items={todays} />
        </Section>
      </div>

      <div className={`${styles.pause} ${styles.rise}`} style={rise(4)}>
        <PauseCard />
      </div>

      <div className={`${styles.setup} ${styles.rise}`} style={rise(5)}>
        <InstallPrompt />
        <NotifyPrompt />
      </div>
    </main>
  );
}
