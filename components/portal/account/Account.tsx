'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';
import { Icon } from '../Icon';
import { Button, PageHeader, Row, Section, useToast } from '../ui';
import { usePortal } from '@/lib/portal/store';
import { cyclePrice, money, planPrice } from '@/lib/portal/pricing';
import type { Cycle, PlanId } from '@/lib/portal/types';
import { BillingSheet } from './BillingSheet';
import { Checklist } from './Checklist';
import { MorningSheet, NotificationsSheet, morningLabel } from './SettingsSheets';
import { freeUntil, longDate } from './dates';
import styles from './Account.module.css';

const LEVEL_NAMES = { 1: 'Asks first', 2: 'Some on his own', 3: 'More on his own' } as const;

type OpenSheet = 'morning' | 'billing' | 'notifications' | null;

export function Account() {
  const { state, resetDemo } = usePortal();
  const toast = useToast();
  const router = useRouter();
  const [sheet, setSheet] = useState<OpenSheet>(null);
  // Stable so open sheets don't re-run their focus effect on every store change.
  const close = useCallback(() => setSheet(null), []);

  const { user, plan } = state;
  const owner = state.onboarding.signedName ?? user?.firstName ?? '';
  const business = user?.business ?? 'Your business';
  const connected = state.connections.filter((c) => c.status === 'connected').length;

  return (
    <main className="p-screen">
      <PageHeader title="Account" />

      <header className={styles.profile}>
        <span className={styles.avatar} aria-hidden="true">{business.charAt(0)}</span>
        <div className={styles.who}>
          <h2 className={styles.business}>{business}</h2>
          <p className="p-small">{owner}</p>
          {user?.email && <p className="p-small">{user.email}</p>}
          {user?.founding && (
            <span className={styles.founding}>
              <Icon name="gift" size={14} />
              Founding client #{user.founding}
            </span>
          )}
        </div>
      </header>

      {plan && <PlanCard planId={plan.id} cycle={plan.cycle} since={plan.since} founding={!!user?.founding} />}

      <Checklist onMorning={() => setSheet('morning')} />

      <Section title="Settings">
        <div className="p-list">
          <Row icon="shield" title="What Jack can do" sub={`Level ${state.level} · ${LEVEL_NAMES[state.level]}`} href="/portal/permissions" />
          <Row icon="plug" title="Connected accounts" href="/portal/connect" end={`${connected} of ${state.connections.length}`} />
          <Row icon="sun" title="Morning check-in" onClick={() => setSheet('morning')} end={morningLabel(state.onboarding.morningAt)} chevron />
          <Row icon="card" title="Billing" onClick={() => setSheet('billing')} chevron />
          <Row icon="bell" title="Notifications" onClick={() => setSheet('notifications')} chevron />
        </div>
      </Section>

      <div className={styles.bottom}>
        <Button variant="secondary" block icon="repeat" onClick={() => { resetDemo(); toast('Demo reset. Fresh start.'); }}>
          Reset demo
        </Button>
        <Button variant="ghost" block icon="logout" onClick={() => router.push('/portal/sign-in')}>
          Sign out
        </Button>
      </div>

      <MorningSheet open={sheet === 'morning'} onClose={close} />
      <BillingSheet open={sheet === 'billing'} onClose={close} />
      <NotificationsSheet open={sheet === 'notifications'} onClose={close} />
    </main>
  );
}

function PlanCard({ planId, cycle, since, founding }: { planId: PlanId; cycle: Cycle; since: string; founding: boolean }) {
  const price = planPrice(planId);
  const billed = cyclePrice(price.monthly, cycle);
  const per = billed.months === 12 ? 'a year' : billed.months === 3 ? 'a quarter' : 'a month';

  return (
    <section className={`p-card ${styles.plan}`} aria-label="Your plan">
      <span className="p-eyebrow">Your plan</span>
      <div className={styles.planName}>
        <span className="p-title-m">{price.name}</span>
        <span className="p-body-2">{price.role}</span>
      </div>

      {founding ? (
        <>
          <dl className={styles.prices}>
            <div><dt>{billed.label}</dt><dd><s>{money(billed.charge)} {per}</s> <strong>$0</strong></dd></div>
            <div><dt>Setup</dt><dd><s>{money(price.setup)}</s> <strong>$0</strong></dd></div>
          </dl>
          <p className={styles.freeUntil}>Free for your first year, until {longDate(freeUntil(since))}</p>
          <p className="p-small">No card needed during your free year. Nothing renews on its own.</p>
        </>
      ) : (
        <dl className={styles.prices}>
          <div><dt>{billed.label}</dt><dd><strong>{money(billed.charge)}</strong> {per}</dd></div>
          {billed.months > 1 && <div><dt>Works out to</dt><dd>{money(billed.perMonth)} a month · {billed.note}</dd></div>}
        </dl>
      )}
    </section>
  );
}
