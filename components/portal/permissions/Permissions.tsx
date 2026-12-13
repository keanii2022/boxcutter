'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Icon } from '../Icon';
import { Button, PageHeader, Section, Switch, useToast } from '../ui';
import { newId, usePortal } from '@/lib/portal/store';
import type { Freedom, FreedomRequest } from '@/lib/portal/types';
import { HistoryList } from './HistoryList';
import { SignOffSheet } from './SignOffSheet';
import { levels } from '@/lib/portal/levels';
import { freedomWords } from '@/lib/portal/seed';
import { both, useLang } from '@/lib/portal/lang';
import s from './Permissions.module.css';


const STAGES: { status: FreedomRequest['status']; label: string; es: string }[] = [
  { status: 'review', label: 'Keani reviewing', es: 'Keani revisando' },
  { status: 'testing', label: 'Testing', es: 'En prueba' },
  { status: 'live', label: 'Live', es: 'Activo' },
];

/** The same line in both languages, for history both sides read. */
const historyLine = (freedom: Freedom, en: (label: string) => string, es: (label: string) => string) =>
  both(en(freedomWords(freedom, 'en').label), es(freedomWords(freedom, 'es').label));

export function Permissions() {
  const { state, update, logHistory } = usePortal();
  const toast = useToast();
  const { tx } = useLang();
  const [asking, setAsking] = useState<Freedom | null>(null);
  const [askOpen, setAskOpen] = useState(false);
  // The "move it along" shortcut is for showing the flow off, so it only appears with ?demo in the address.
  const [demo, setDemo] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setDemo(new URLSearchParams(window.location.search).has('demo')));
    return () => cancelAnimationFrame(id);
  }, []);

  const pendingFor = (freedomId: string) => state.requests.find((r) => r.freedomId === freedomId && r.status !== 'live');

  const turnOff = (freedom: Freedom) => {
    update((st) => ({ ...st, freedoms: st.freedoms.map((f) => (f.id === freedom.id ? { ...f, on: false } : f)) }));
    logHistory('you', historyLine(freedom, (l) => `Turned off: ${l}`, (l) => `Apagó: ${l}`));
    toast(tx("Turned off. Keani's been told.", 'Apagado. Ya le avisamos a Keani.'));
  };

  const openAsk = (freedom: Freedom) => {
    setAsking(freedom);
    setAskOpen(true);
  };

  const sign = (freedom: Freedom, signedName: string, signedAt: string) => {
    update((st) => ({ ...st, requests: [...st.requests, { id: newId(), freedomId: freedom.id, signedName, signedAt, status: 'review' }] }));
    logHistory('you', historyLine(freedom, (l) => `Asked for: ${l} (signed)`, (l) => `Pidió: ${l} (firmado)`));
    setAskOpen(false);
    toast(tx('Sent to Keani. You’ll hear when it’s on.', 'Enviado a Keani. Te avisamos cuando esté activo.'));
  };

  const advance = (request: FreedomRequest, freedom: Freedom) => {
    const next = request.status === 'review' ? 'testing' : 'live';
    update((st) => ({
      ...st,
      requests: st.requests.map((r) => (r.id === request.id ? { ...r, status: next } : r)),
      freedoms: next === 'live' ? st.freedoms.map((f) => (f.id === freedom.id ? { ...f, on: true } : f)) : st.freedoms,
    }));
    if (next === 'live') {
      logHistory('Keani', historyLine(freedom, (l) => `Turned on: ${l}`, (l) => `Activó: ${l}`));
      toast(tx(`${freedomWords(freedom).label} is on.`, `${freedomWords(freedom).label}: activo.`));
    }
  };

  return (
    <main className="p-screen">
      <Link href="/portal/account" className="p-back">
        <Icon name="arrowLeft" size={18} />{tx('Account', 'Cuenta')}
      </Link>
      <PageHeader title={tx('What Jack can do', 'Lo que Jack puede hacer')} sub={tx('You decide how much he handles. Stopping is always one tap.', 'Tú decides cuánto maneja. Pararlo siempre está a un toque.')} />

      <section className={`p-card ${s.levelCard}`} aria-label={tx('Jack’s level', 'Nivel de Jack')}>
        <div className={s.levelHead}>
          <span className="p-eyebrow">{tx('Right now', 'Ahora mismo')}</span>
          <span className={s.levelNow}>{tx('Level', 'Nivel')} {state.level}: {levels()[state.level - 1].name}</span>
        </div>
        <ol className={s.ladder}>
          {levels().map((step) => {
            const freedoms = state.freedoms.filter((f) => f.level === step.level);
            return (
              <li key={step.level} className={s.rung} data-here={step.level === state.level} data-reached={step.level <= state.level}>
                <span className={s.rungMark} aria-hidden="true">{step.level}</span>
                <div className={s.rungBody}>
                  <div className={s.rungTitle}>
                    {step.name}
                    {step.level === state.level && <span className="p-badge">{tx('You’re here', 'Estás aquí')}</span>}
                  </div>
                  <p className={s.rungLine}>{step.line}</p>
                  {freedoms.length > 0 && (
                    <ul className={s.rungFreedoms}>
                      {freedoms.map((f) => (
                        <li key={f.id} data-on={f.on}>
                          <Icon name={f.on ? 'check' : 'lock'} size={13} stroke={f.on ? 2.4 : 1.75} />
                          {freedomWords(f).label}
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
          <p className={s.ruleTitle}>{tx('New contacts always need your OK', 'Los contactos nuevos siempre necesitan tu OK')}</p>
          <p className="p-small">{tx('Anyone Jack hasn’t talked to before waits for you. This never changes, whatever the level.', 'Quien no haya hablado antes con Jack espera por ti. Esto nunca cambia, sea cual sea el nivel.')}</p>
        </div>
      </div>

      <Section title={tx('Things Jack can do on his own', 'Lo que Jack puede hacer por su cuenta')}>
        <ul className="p-list">
          {state.freedoms.map((freedom, i) => {
            const pending = freedom.on ? undefined : pendingFor(freedom.id);
            const at = pending ? STAGES.findIndex((x) => x.status === pending.status) : -1;
            const words = freedomWords(freedom);
            return (
              <li key={freedom.id} className={s.freedom} style={{ animationDelay: `${i * 50}ms` }}>
                <div className={s.freedomTop}>
                  <div className={s.freedomText}>
                    <span className={s.freedomLabel}>{words.label}</span>
                    <span className="p-row-sub">{words.detail}</span>
                  </div>
                  {freedom.on ? (
                    <Switch on label={tx(`Turn off: ${words.label}`, `Apagar: ${words.label}`)} onChange={() => turnOff(freedom)} />
                  ) : !pending && (
                    <Button small variant="secondary" onClick={() => openAsk(freedom)}>{tx('Ask for this', 'Pedir esto')}</Button>
                  )}
                </div>
                {pending && (
                  <div className={s.pending}>
                    <ol className={s.stages} aria-label={tx('Request status', 'Estado de la solicitud')}>
                      {STAGES.map((stage, idx) => (
                        <li key={stage.status} data-done={idx < at} data-current={idx === at}>
                          <span className={s.stageDot} aria-hidden="true">{idx < at && <Icon name="check" size={11} stroke={2.6} />}</span>
                          {tx(stage.label, stage.es)}
                        </li>
                      ))}
                    </ol>
                    {demo && <button type="button" className={s.demoNudge} onClick={() => advance(pending, freedom)}>{tx('Demo: move it along', 'Demo: avanzar')}</button>}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Section>

      <HistoryList events={state.history} />

      <SignOffSheet freedom={asking} open={askOpen} onClose={() => setAskOpen(false)} onSign={sign} />
    </main>
  );
}
