'use client';

import { useState } from 'react';
import type { StepProps } from './steps';
import type { CallsPerDay, Cycle } from '@/lib/portal/types';
import { accountInfo, taskInfo } from '@/lib/portal/catalog';
import { cyclePrice, money, planFor, planPrice } from '@/lib/portal/pricing';
import { FOUNDING } from '../../../prototype/alley/jack/facts.js';
import { Button, Chip, PageHeader, Section, haptic } from '../ui';
import { Icon } from '../Icon';
import { Money } from './plan-money';
import { LEVELS } from '@/lib/portal/levels';
import styles from './PlanPreview.module.css';

const MORNING_TIMES = ['06:30', '07:00', '07:30', '08:00', '08:30', '09:00'];

const CALL_OPTIONS: { id: CallsPerDay; label: string; line: string }[] = [
  { id: 'none', label: 'No calls', line: 'Jack: texts, email and DMs' },
  { id: 'some', label: 'A few a day', line: 'Jacques picks up' },
  { id: 'busy', label: 'Up to 15 a day', line: 'Jacques picks up' },
  { id: 'packed', label: 'More than 15', line: 'Priced with you' },
];

const CYCLES: Cycle[] = ['monthly', 'quarterly', 'yearly'];

const timeText = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return `${h > 12 ? h - 12 : h}:${String(m).padStart(2, '0')}`;
};

const yearFromToday = () => {
  const d = new Date();
  d.setFullYear(d.getFullYear() + 1);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

export function PlanPreview({ ob, set, next, gift }: StepProps) {
  const calls = ob.callsPerDay ?? 'none';
  const planId = planFor(calls);
  const quote = planId === 'quote';
  const plan = planPrice(quote ? 'jacques' : planId);
  const cycle: Cycle = gift ? 'yearly' : ob.cycle;
  const price = cyclePrice(plan.monthly, cycle);
  const founding = planPrice('jacques', { founding: true });
  const [levelsOpen, setLevelsOpen] = useState(false);

  return (
    <div>
      <PageHeader eyebrow="Your plan" title="Here’s the plan" sub="Look it over. You can change any of it later." />

      <Section title={`${plan.name}’s job list`}>
        {ob.tasks.length ? (
          <ul className="p-list">
            {ob.tasks.map((id) => {
              const t = taskInfo(id);
              return (
                <li key={id} className="p-row">
                  <span className="p-row-icon"><Icon name={t.icon} size={19} /></span>
                  <span className="p-row-main"><span className="p-row-title">{t.label}</span></span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className={styles.quiet}>Nothing picked yet. Keani will suggest a few to start.</p>
        )}
      </Section>

      <Section title="How he works">
        <div className={styles.note}>
          <span className={styles.noteIcon}><Icon name="shield" size={22} /></span>
          <div>
            <p className={styles.noteTitle}>He starts out asking first.</p>
            <p className={styles.noteSub}>You OK every email, post and reply. He gets more freedom only when you say so.</p>
            <button
              type="button"
              className={styles.levelsToggle}
              aria-expanded={levelsOpen}
              onClick={() => { haptic(8); setLevelsOpen((o) => !o); }}
            >
              {levelsOpen ? 'Hide the levels' : `See all ${LEVELS.length} levels`}
              <Icon name="chevronDown" size={14} />
            </button>
            <div className={styles.levels} data-open={levelsOpen || undefined} inert={!levelsOpen}>
              <ol className={styles.levelsInner}>
                {LEVELS.map((l) => (
                  <li key={l.level} className={styles.level} data-current={l.level === 1 || undefined}>
                    <span className={styles.levelNum}>{l.level}</span>
                    <span>
                      <span className={styles.levelName}>{l.name}{l.level === 1 && <em className={styles.levelHere}>you start here</em>}</span>
                      <span className={styles.levelLine}>{l.line}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </Section>

      <Section title="Morning check-in">
        <p className={styles.ask}>When should he check in each morning?</p>
        <div className={styles.chipRow} role="group" aria-label="Morning check-in time">
          {MORNING_TIMES.map((t) => (
            <Chip key={t} picked={ob.morningAt === t} onClick={() => set({ morningAt: t })}>
              {timeText(t)}
            </Chip>
          ))}
        </div>
      </Section>

      <Section title="Apps Jack can read">
        {ob.accounts.length ? (
          <ul className={styles.boxRow}>
            {ob.accounts.map((id) => {
              const a = accountInfo(id);
              return (
                <li key={id} className={styles.boxChip}><Icon name={a.icon} size={15} />{a.label}</li>
              );
            })}
          </ul>
        ) : (
          <p className={styles.quiet}>No accounts yet. You can add them any time.</p>
        )}
      </Section>

      <Section title="Phone calls">
        <p className={styles.ask}>Jack handles texts, email and DMs. Want your phone answered too? That&apos;s <strong>Jacques</strong>: Jack with a phone line.</p>
        <p className={styles.askSmall}>About how many calls a day?</p>
        <div className={styles.calls} role="radiogroup" aria-label="Phone calls a day">
          {CALL_OPTIONS.map((o) => (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={calls === o.id}
              className={styles.call}
              onClick={() => { haptic(10); set({ callsPerDay: o.id }); }}
            >
              <span className={styles.callLabel}>{o.label}</span>
              <span className={styles.callLine}>{o.line}</span>
            </button>
          ))}
        </div>
      </Section>

      <Section title="Price">
        {quote ? (
          <div className={styles.priceCard}>
            <div className={styles.hire}>
              <span className={styles.hireName}>Jacques</span>
              <span className={styles.hireRole}>the pro · a bigger phone line</span>
            </div>
            <p className={styles.quoteBig}>Keani will quote this</p>
            <p className={styles.noteSub}>Past about 15 calls a day the setup is custom. The price comes with his review.</p>
          </div>
        ) : gift ? (
          <div className={styles.priceCard}>
            <div className={styles.hire}>
              <span className={styles.hireName}>{plan.name}</span>
              <span className={styles.hireRole}>{plan.role} · {plan.does}</span>
              <span className={`p-badge p-badge--green ${styles.giftBadge}`}><Icon name="gift" size={14} />Founding gift</span>
            </div>
            <dl className={styles.receipt}>
              <div className={styles.line}>
                <dt>Setup<span className={styles.lineSub}>− <Money value={plan.setup} /> founding gift</span></dt>
                <dd><s className={styles.was}><Money value={plan.setup} /></s><span className={styles.free}>$0</span></dd>
              </div>
              <div className={styles.line}>
                <dt>Yearly plan<span className={styles.lineSub}>− 100% for the first year</span></dt>
                <dd><s className={styles.was}><Money value={price.charge} />/yr</s><span className={styles.free}>$0</span></dd>
              </div>
              <div className={`${styles.line} ${styles.total}`}>
                <dt>Due today</dt>
                <dd><span className={styles.totalNum}>$0</span></dd>
              </div>
            </dl>
            <p className={styles.giftEnds}>Your free year ends {yearFromToday()}.</p>
            <p className={styles.noteSub}>No card needed. Nothing renews on its own: a month before it ends, Jack asks if you want to keep going.</p>
          </div>
        ) : (
          <>
            <div className={styles.priceCard}>
              <div className={styles.segments} role="radiogroup" aria-label="How often you pay">
                {CYCLES.map((c) => {
                  const p = cyclePrice(plan.monthly, c);
                  return (
                    <button
                      key={c}
                      type="button"
                      role="radio"
                      aria-checked={cycle === c}
                      className={styles.segment}
                      onClick={() => { haptic(); set({ cycle: c }); }}
                    >
                      <span>{p.label}</span>
                      <span className={styles.segmentNote}>{c === 'monthly' ? 'Flexible' : p.note.split(' · ')[0]}</span>
                    </button>
                  );
                })}
              </div>
              <div className={styles.hire}>
                <span className={styles.hireName}>{plan.name}</span>
                <span className={styles.hireRole}>{plan.role} · {plan.does}</span>
                {plan.phone && <span className={`p-badge p-badge--quiet ${styles.giftBadge}`}><Icon name="phone" size={13} />Phone line</span>}
              </div>
              <p className={styles.big}>
                <Money value={price.perMonth} className={styles.bigNum} />
                <span className={styles.per}>/mo</span>
              </p>
              <p className={styles.billing}>
                {cycle === 'monthly' ? (
                  'Billed monthly. Cancel anytime.'
                ) : (
                  <>
                    <span>Billed <Money value={price.charge} /> {cycle === 'yearly' ? 'a year' : 'every 3 months'}</span>
                    <span className={styles.save}>Save <Money value={price.saving} /></span>
                  </>
                )}
              </p>
              <div className={styles.setup}>
                <span>Setup, one time</span>
                <Money value={plan.setup} className={styles.setupNum} />
              </div>
            </div>
            {plan.id === 'jacques' && (
              <div className={styles.founding}>
                <Icon name="star" size={18} />
                <p>
                  <strong>Founding offer.</strong> The first {FOUNDING.spots} Jacques clients get setup for {money(founding.setup)} instead
                  of {money(plan.setup)} and keep {money(founding.monthly)} a month for good, in exchange for feedback while he’s new.
                </p>
              </div>
            )}
          </>
        )}
      </Section>

      <Section title="When he can go live">
        <div className={styles.note}>
          <span className={styles.noteIcon}><Icon name="hourglass" size={22} /></span>
          <div>
            <p className={styles.noteTitle}>{plan.phone ? 'About a week, sometimes longer' : 'About a week'}</p>
            <p className={styles.noteSub}>
              {plan.phone
                ? 'His phone line needs a texting registration with the phone carriers. That can add a few days to a few weeks.'
                : 'He reads the apps you connect (read-only), learns who your clients are, then gets to work.'}
            </p>
          </div>
        </div>
      </Section>

      <p className={styles.closing}>
        <Icon name="check" size={16} stroke={2.2} />
        Keani reviews this and gets back to you within 1 business day.
      </p>

      <div className="p-step-footer">
        <Button block onClick={next}>Looks good</Button>
      </div>
    </div>
  );
}
