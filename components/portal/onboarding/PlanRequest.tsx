'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { newId, nowIso, usePortal } from '@/lib/portal/store';
import { demoState } from '@/lib/portal/seed';
import { accountLabel, taskLabel } from '@/lib/portal/catalog';
import { cyclePrice, money, planFor, planPrice } from '@/lib/portal/pricing';
import type { GoalPick, Onboarding, PortalUser } from '@/lib/portal/types';
import type { StepProps } from './steps';
import { Button } from '../ui';
import { Icon } from '../Icon';
import { getLang, useLang } from '@/lib/portal/lang';
import s from './Done.module.css';

const SPARKS = 12;
const GOALS: Record<GoalPick, string> = { money: 'More money', time: 'More time', both: 'More money and time' };

const looksLikeEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
const looksLikePhone = (v: string) => v.replace(/\D/g, '').length >= 10;

// Keani reads these, so the labels and picks go in English whatever the portal's language.
// Rows for the same /api/plan email the site chat sends, so a portal sign-up lands in Keani's inbox the same way.
function planRows(ob: Onboarding, user: PortalUser | null, contact: string) {
  const pick = planFor(ob.callsPerDay);
  let plan = 'Wants a quote (15+ calls a day)';
  if (pick !== 'quote') {
    const price = planPrice(pick);
    const cycle = cyclePrice(price.monthly, ob.cycle);
    plan = `${price.name}, ${money(cycle.charge)} ${cycle.label.toLowerCase()} + ${money(price.setup)} setup`;
  }
  return {
    Name: user?.firstName ?? '',
    Business: user?.business ?? '',
    Work: user?.kind ?? '',
    Contact: contact,
    Wants: ob.goal ? GOALS[ob.goal] : '',
    'Off their plate': ob.tasks.map((t) => taskLabel(t, 'en')).join(', '),
    Accounts: ob.accounts.map((a) => accountLabel(a, 'en')).join(', ') || 'None picked',
    Plan: plan,
    Signed: ob.signedName ? `Yes, as ${ob.signedName}` : 'No',
    From: 'Portal sign-up',
  };
}

/** The end of sign-up for anyone without an invite: their picks go to Keani as a plan, not into an empty desk. */
export function PlanRequest({ ob }: StepProps) {
  const router = useRouter();
  const { state, update } = usePortal();
  const user = state.user;
  // The pretend Google sign-in hands back a placeholder address, so only prefill a real one.
  const [contact, setContact] = useState(user?.email && !user.email.endsWith('.example') ? user.email : '');
  const [stage, setStage] = useState<'ask' | 'sending' | 'sent'>(state.planRequest ? 'sent' : 'ask');
  const [problem, setProblem] = useState('');
  const { tx } = useLang();

  const send = async (e: FormEvent) => {
    e.preventDefault();
    const value = contact.trim();
    if (!looksLikeEmail(value) && !looksLikePhone(value)) {
      setProblem(tx('A phone number or email, so Keani can reach you.', 'Un teléfono o correo, para que Keani te pueda contactar.'));
      return;
    }
    setProblem('');
    setStage('sending');
    try {
      const res = await fetch('/api/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: `portal-${newId()}`, plan: planRows(ob, user, value), facts: {}, transcript: [], final: true, booked: false, lang: getLang() }),
      });
      if (!res.ok) throw new Error(String(res.status));
    } catch {
      setStage('ask');
      setProblem(tx('That didn’t go through. Check your connection and try again.', 'No se pudo enviar. Revisa tu conexión e inténtalo otra vez.'));
      return;
    }
    update((st) => ({ ...st, planRequest: { at: nowIso(), contact: value, user: st.user } }));
    setStage('sent');
  };

  const sampleDesk = () => {
    const request = state.planRequest;
    update(() => ({ ...demoState(), planRequest: request }));
    router.push('/portal');
  };

  if (stage !== 'sent') {
    return (
      <form className={s.done} onSubmit={send} noValidate>
        <div className={s.hero}>
          <h1 className="p-title">{tx('Where can Keani reach you?', '¿Dónde te puede contactar Keani?')}</h1>
          <p className={`p-body-2 ${s.lede}`}>
            {tx('Keani reads every plan and gets back to you within a day to set Jack up with you.', 'Keani lee cada plan y te responde en menos de un día para preparar a Jack contigo.')}
          </p>
          <label className={s.contact}>
            <span className={s.contactLabel}>{tx('Phone or email', 'Teléfono o correo')}</span>
            <input
              className="p-field"
              value={contact}
              onChange={(e) => { setContact(e.target.value); setProblem(''); }}
              placeholder={tx('(415) 555-0123 or you@email.com', '(415) 555-0123 o tu@correo.com')}
              autoComplete="email"
              inputMode="email"
              aria-invalid={Boolean(problem)}
              disabled={stage === 'sending'}
            />
            {problem && <span className={s.problem} role="alert">{problem}</span>}
          </label>
        </div>
        <div className="p-step-footer">
          <Button block icon="arrowRight" type="submit" disabled={stage === 'sending'}>
            {stage === 'sending' ? tx('Sending…', 'Enviando…') : tx('Send my plan to Keani', 'Enviar mi plan a Keani')}
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className={s.done}>
      <div className={s.hero}>
        <div className={s.burst} aria-hidden="true">
          <span className={s.glow} />
          {Array.from({ length: SPARKS }, (_, i) => (
            <span key={i} className={s.spark} style={{ '--angle': `${(360 / SPARKS) * i}deg`, '--delay': `${(i % 3) * 40}ms` } as React.CSSProperties} />
          ))}
          <span className={s.mark}><Icon name="check" size={34} stroke={2.4} /></span>
        </div>
        <h1 className="p-title">{tx('Got it', 'Listo')}{user?.firstName ? `, ${user.firstName}` : ''}.</h1>
        <p className={`p-body-2 ${s.lede}`}>
          {tx('Keani will reach out within a day. While you wait, look around a sample desk: a made-up dog groomer, so you can see what Jack does all day.', 'Keani te contacta en menos de un día. Mientras, date una vuelta por un escritorio de muestra: una estética canina inventada, para que veas lo que Jack hace todo el día.')}
        </p>
      </div>
      <div className={`p-step-footer ${s.twoButtons}`}>
        <Button block icon="arrowRight" onClick={sampleDesk}>{tx('See a sample desk', 'Ver un escritorio de muestra')}</Button>
        {/* The site is plain HTML served at /, outside the Next app, so this is a full page load on purpose. */}
        <a className="p-btn p-btn--ghost p-btn--block" href="/">{tx('Back to the site', 'Volver al sitio')}</a>
      </div>
    </div>
  );
}
