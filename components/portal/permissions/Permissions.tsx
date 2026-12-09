'use client';

import { useState } from 'react';
import { Icon } from '../Icon';
import { Button, PageHeader, Section, Switch, useToast } from '../ui';
import { newId, usePortal } from '@/lib/portal/store';
import type { Freedom, FreedomRequest } from '@/lib/portal/types';
import { HistoryList } from './HistoryList';
import { SignOffSheet } from './SignOffSheet';
import s from './Permissions.module.css';

const LEVELS = [
  { level: 1, name: 'Asks first', line: 'Every message waits for your OK.' },
  { level: 2, name: 'Handles the routine', line: 'Everyday replies and reminders on his own. He tells you after.' },
  { level: 3, name: 'Runs it', line: 'Follow-ups and posts go out on his own.' },
] as const;

const STAGES: { status: FreedomRequest['status']; label: string }[] = [
  { status: 'review', label: 'Keani reviewing' },
  { status: 'testing', label: 'Testing' },
  { status: 'live', label: 'Live' },
];

export function Permissions() {
  const { state, update, logHistory } = usePortal();
  const toast = useToast();
  const [asking, setAsking] = useState<Freedom | null>(null);
  const [askOpen, setAskOpen] = useState(false);

  const pendingFor = (freedomId: string) => state.requests.find((r) => r.freedomId === freedomId && r.status !== 'live');

  const turnOff = (freedom: Freedom) => {
    update((st) => ({ ...st, freedoms: st.freedoms.map((f) => (f.id === freedom.id ? { ...f, on: false } : f)) }));
    logHistory('you', `Turned off: ${freedom.label}`);
    toast("Turned off. Keani's been told.");
  };

  const openAsk = (freedom: Freedom) => {
    setAsking(freedom);
    setAskOpen(true);
  };

  const sign = (freedom: Freedom, signedName: string, signedAt: string) => {
    update((st) => ({ ...st, requests: [...st.requests, { id: newId(), freedomId: freedom.id, signedName, signedAt, status: 'review' }] }));
    logHistory('you', `Asked for: ${freedom.label} (signed)`);
    setAskOpen(false);
    toast('Sent to Keani. You’ll hear when it’s on.');
  };

  const advance = (request: FreedomRequest, freedom: Freedom) => {
    const next = request.status === 'review' ? 'testing' : 'live';
    update((st) => ({
      ...st,
      requests: st.requests.map((r) => (r.id === request.id ? { ...r, status: next } : r)),
      freedoms: next === 'live' ? st.freedoms.map((f) => (f.id === freedom.id ? { ...f, on: true } : f)) : st.freedoms,
    }));
    if (next === 'live') {
      logHistory('Keani', `Turned on: ${freedom.label}`);
      toast(`${freedom.label} is on.`);
    }
  };

  return (
    <>
      <main className="p-screen">
        <PageHeader title="What Jack can do" sub="You decide how much he handles. Stopping is always one tap." />

        <section className={`p-card ${s.levelCard}`} aria-label="Jack's level">
          <div className={s.levelHead}>
            <span className="p-eyebrow">Right now</span>
            <span className={s.levelNow}>Level {state.level}: {LEVELS[state.level - 1].name}</span>
          </div>
          <ol className={s.ladder}>
            {LEVELS.map((step) => {
              const freedoms = state.freedoms.filter((f) => f.level === step.level);
              return (
                <li key={step.level} className={s.rung} data-here={step.level === state.level} data-reached={step.level <= state.level}>
                  <span className={s.rungMark} aria-hidden="true">{step.level}</span>
                  <div className={s.rungBody}>
                    <div className={s.rungTitle}>
                      {step.name}
                      {step.level === state.level && <span className="p-badge">You’re here</span>}
                    </div>
                    <p className={s.rungLine}>{step.line}</p>
                    {freedoms.length > 0 && (
                      <ul className={s.rungFreedoms}>
                        {freedoms.map((f) => (
                          <li key={f.id} data-on={f.on}>
                            <Icon name={f.on ? 'check' : 'lock'} size={13} stroke={f.on ? 2.4 : 1.75} />
                            {f.label}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        <div className={`p-card ${s.rule}`}>
          <span className={s.ruleIcon}><Icon name="lock" size={19} /></span>
          <div>
            <p className={s.ruleTitle}>New contacts always need your OK</p>
            <p className="p-small">Anyone Jack hasn’t talked to before waits for you. This never changes, whatever the level.</p>
          </div>
        </div>

        <Section title="Freedoms">
          <ul className="p-list">
            {state.freedoms.map((freedom, i) => {
              const pending = freedom.on ? undefined : pendingFor(freedom.id);
              const at = pending ? STAGES.findIndex((x) => x.status === pending.status) : -1;
              return (
                <li key={freedom.id} className={s.freedom} style={{ animationDelay: `${i * 50}ms` }}>
                  <div className={s.freedomTop}>
                    <div className={s.freedomText}>
                      <span className={s.freedomLabel}>{freedom.label}</span>
                      <span className="p-row-sub">{freedom.detail}</span>
                      <span className={s.freedomLevel}>Level {freedom.level}{freedom.on ? ' · On' : ''}</span>
                    </div>
                    {freedom.on ? (
                      <Switch on label={`Turn off: ${freedom.label}`} onChange={() => turnOff(freedom)} />
                    ) : !pending && (
                      <Button small variant="secondary" onClick={() => openAsk(freedom)}>Ask for this</Button>
                    )}
                  </div>
                  {pending && (
                    <div className={s.pending}>
                      <ol className={s.stages} aria-label="Request status">
                        {STAGES.map((stage, idx) => (
                          <li key={stage.status} data-done={idx < at} data-current={idx === at}>
                            <span className={s.stageDot} aria-hidden="true">{idx < at && <Icon name="check" size={11} stroke={2.6} />}</span>
                            {stage.label}
                          </li>
                        ))}
                      </ol>
                      <button type="button" className={s.demoNudge} onClick={() => advance(pending, freedom)}>Demo: move it along</button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </Section>

        <HistoryList events={state.history} />
      </main>

      {/* Outside <main>: .p-screen is its own stacking layer, which would put the sheet under the tab bar. */}
      <SignOffSheet freedom={asking} open={askOpen} onClose={() => setAskOpen(false)} onSign={sign} />
    </>
  );
}
