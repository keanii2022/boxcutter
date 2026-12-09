'use client';

import { useState } from 'react';
import { Icon } from '../Icon';
import { Button, Chip, Sheet, Switch, useToast } from '../ui';
import { usePortal } from '@/lib/portal/store';
import { isMorningTask, tickChecklist } from './checklistMatch';
import styles from './Account.module.css';

const MORNING_TIMES = ['06:30', '07:00', '07:30', '08:00', '08:30', '09:00'];

/** "07:30" -> "7:30 AM" */
export function morningLabel(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')}\u00a0${h < 12 ? 'AM' : 'PM'}`;
}

export function MorningSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, update } = usePortal();
  const toast = useToast();
  const [picked, setPicked] = useState(state.onboarding.morningAt);
  const [wasOpen, setWasOpen] = useState(open);
  // Each time it opens, start from what's saved.
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setPicked(state.onboarding.morningAt);
  }

  const save = () => {
    update((s) => tickChecklist({ ...s, onboarding: { ...s.onboarding, morningAt: picked } }, isMorningTask));
    toast(`Jack checks in at ${morningLabel(picked)}`);
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title="Morning check-in">
      <p className="p-body-2">Each morning I send you one note: what&rsquo;s waiting for your OK and what I did overnight.</p>
      <div className={styles.times} role="group" aria-label="Check-in time">
        {MORNING_TIMES.map((t) => (
          <Chip key={t} picked={picked === t} onClick={() => setPicked(t)}>{morningLabel(t)}</Chip>
        ))}
      </div>
      <Button block onClick={save}>Check in at {morningLabel(picked)}</Button>
    </Sheet>
  );
}

const NOTIFY_KEY = 'bc-portal-notify-v1';
type NotifyPrefs = { drafts: boolean; daily: boolean; weekly: boolean };
const NOTIFY_DEFAULTS: NotifyPrefs = { drafts: true, daily: true, weekly: true };

// PortalState has no slot for these yet, so they keep their own small key until the real backend (Step 64.10).
function loadPrefs(): NotifyPrefs {
  try {
    return { ...NOTIFY_DEFAULTS, ...JSON.parse(localStorage.getItem(NOTIFY_KEY) ?? '{}') };
  } catch {
    return NOTIFY_DEFAULTS;
  }
}

const NOTIFY_ROWS: { key: keyof NotifyPrefs; title: string; sub: string }[] = [
  { key: 'drafts', title: 'Drafts waiting', sub: 'When something needs your OK' },
  { key: 'daily', title: 'Daily summary', sub: 'What I did today, in the evening' },
  { key: 'weekly', title: 'Weekly note', sub: 'What worked this week, on Mondays' },
];

export function NotificationsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [prefs, setPrefs] = useState(loadPrefs);

  const set = (key: keyof NotifyPrefs, on: boolean) => {
    const next = { ...prefs, [key]: on };
    setPrefs(next);
    try { localStorage.setItem(NOTIFY_KEY, JSON.stringify(next)); } catch {}
  };

  return (
    <Sheet open={open} onClose={onClose} title="Notifications">
      <p className="p-body-2">Pick what I tap you on the shoulder for.</p>
      <div className={`p-list ${styles.sheetList}`}>
        {NOTIFY_ROWS.map((row) => (
          <div key={row.key} className="p-row">
            <span className="p-row-main">
              <span className="p-row-title">{row.title}</span>
              <span className="p-row-sub">{row.sub}</span>
            </span>
            <Switch on={prefs[row.key]} onChange={(on) => set(row.key, on)} label={row.title} />
          </div>
        ))}
        <div className="p-row">
          <span className="p-row-main">
            <span className="p-row-title">Emergencies</span>
            <span className="p-row-sub">An angry customer or anything urgent. Always on.</span>
          </span>
          <span className={styles.locked}><Icon name="lock" size={15} /> On</span>
        </div>
      </div>
    </Sheet>
  );
}
