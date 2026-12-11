'use client';

import { useState, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import { newId, nowIso, usePortal } from '@/lib/portal/store';
import { planFor } from '@/lib/portal/pricing';
import type { StepProps } from './steps';
import { Button } from '../ui';
import { Icon } from '../Icon';
import { PlanRequest } from './PlanRequest';
import s from './Done.module.css';

const SPARKS = 12;

type Device = 'iphone' | 'android' | 'other';

const noSubscribe = () => () => {};
function readDevice(): Device | 'installed' {
  const installed = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone;
  const ua = navigator.userAgent;
  return installed ? 'installed' : /iPhone|iPad|iPod/.test(ua) ? 'iphone' : /Android/.test(ua) ? 'android' : 'other';
}

const ShareGlyph = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 14.5V3.5M8 7.5l4-4 4 4M8.5 10.5H6a1 1 0 0 0-1 1V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8.5a1 1 0 0 0-1-1h-2.5" />
  </svg>
);
const MenuGlyph = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="12" cy="5" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="12" cy="19" r="1.8" />
  </svg>
);
const AddGlyph = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
    <rect x="4" y="4" width="16" height="16" rx="4" /><path d="M12 8.5v7M8.5 12h7" />
  </svg>
);

function HomeScreenSteps({ device }: { device: Device }) {
  const steps = device === 'android'
    ? [{ art: <MenuGlyph />, text: 'Tap the menu' }, { art: <AddGlyph />, text: 'Add to Home screen' }]
    : [{ art: <ShareGlyph />, text: 'Tap Share' }, { art: <AddGlyph />, text: 'Add to Home Screen' }];
  return (
    <ol className={s.homeSteps}>
      {steps.map((step, i) => (
        <li key={step.text} className={s.homeStep}>
          <span className={s.homeArt}>{step.art}</span>
          <span className={s.homeStepText}><b>{i + 1}</b>{step.text}</span>
        </li>
      ))}
      <li className={s.homeStep}>
        <span className={`${s.homeArt} ${s.homeApp}`}><Icon name="box" size={20} stroke={2} /></span>
        <span className={s.homeStepText}><b>3</b>Open Jack</span>
      </li>
    </ol>
  );
}

// Only invited clients get a desk of their own; everyone else's sign-up becomes a plan request to Keani.
export function Done(props: StepProps) {
  const { state } = usePortal();
  return state.invite ? <ClientDone {...props} /> : <PlanRequest {...props} />;
}

function ClientDone({ ob }: StepProps) {
  const router = useRouter();
  const { update } = usePortal();
  const [leaving, setLeaving] = useState(false);
  // null on the server, so the server and phone render the same first frame.
  const device = useSyncExternalStore(noSubscribe, readDevice, () => null);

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

      {device && device !== 'installed' && (
        <div className={`p-card ${s.hint}`}>
          <span className={s.hintTitle}>Put Jack on your home screen</span>
          <span className={s.hintLine}>
            Your morning check-in and anything waiting for your OK, one tap away. It opens full screen, like an app.
          </span>
          <HomeScreenSteps device={device} />
          {device === 'iphone' && <span className={s.hintSmall}>Share is at the bottom in Safari, top right in Chrome.</span>}
        </div>
      )}

      <div className="p-step-footer">
        <Button block icon="arrowRight" onClick={finish} disabled={leaving}>Go to your portal</Button>
      </div>
    </div>
  );
}
