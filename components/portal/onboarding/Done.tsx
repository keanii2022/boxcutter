'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { newId, nowIso, usePortal } from '@/lib/portal/store';
import { planFor } from '@/lib/portal/pricing';
import type { StepProps } from './steps';
import { Button } from '../ui';
import { Icon } from '../Icon';
import s from './Done.module.css';

const SPARKS = 12;

export function Done({ ob }: StepProps) {
  const router = useRouter();
  const { update } = usePortal();
  const [leaving, setLeaving] = useState(false);

  const finish = () => {
    if (leaving) return;
    setLeaving(true);
    const now = nowIso();
    update((st) => ({
      ...st,
      onboarding: { ...st.onboarding, done: true },
      plan: { id: planFor(st.onboarding.callsPerDay) === 'jacques' ? 'jacques' : 'jack', cycle: ob.cycle, since: now },
      activity: [{ id: newId(), at: now, kind: 'system', text: 'Your plan went to Keani for review' }, ...st.activity],
      history: [{ id: newId(), at: now, who: 'you', text: 'Sent your plan to Keani' }, ...st.history],
      // Each account they picked becomes a card on the Connect checklist.
      connections: [
        ...st.connections,
        ...st.onboarding.accounts
          .filter((account) => !st.connections.some((c) => c.account === account))
          .map((account) => ({ account, status: 'todo' as const, scopes: [] })),
      ],
      checklist: st.onboarding.accounts.length && !st.checklist.some((t) => t.id === 'connect-accounts')
        ? [{ id: 'connect-accounts', title: 'Connect your accounts', detail: 'So Jack can start the moment Keani approves your plan.', from: 'Keani' as const, done: false, href: '/portal/connect' }, ...st.checklist]
        : st.checklist,
      chat: st.chat.length ? st.chat : [{
        id: newId(), from: 'jack' as const, at: now,
        text: `Hi${st.user?.firstName ? ` ${st.user.firstName}` : ''}, I'm reading your answers now. Keani reviews your plan within 1 business day. While you wait, connecting your accounts lets me start right away.`,
      }],
    }));
    router.push('/portal');
  };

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
        <h1 className="p-title">You’re in.</h1>
        <p className={`p-body-2 ${s.lede}`}>
          Keani reviews your plan within 1 business day. You’ll get a notification when it’s ready.
        </p>
      </div>

      <div className={`p-card ${s.hint}`}>
        <span className={s.hintIcon} aria-hidden="true">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 14.5V3.5M8 7.5l4-4 4 4M8.5 10.5H6a1 1 0 0 0-1 1V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8.5a1 1 0 0 0-1-1h-2.5" />
          </svg>
        </span>
        <span className={s.hintText}>
          <span className={s.hintTitle}>Keep Jack one tap away</span>
          <span className={s.hintLine}>In Safari, tap Share, then Add to Home Screen. It opens like an app.</span>
        </span>
      </div>

      <div className="p-step-footer">
        <Button block icon="arrowRight" onClick={finish} disabled={leaving}>Go to your portal</Button>
      </div>
    </div>
  );
}
