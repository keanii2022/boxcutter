'use client';

import { useState } from 'react';
import type { Activity, ActivityKind, IconName } from '@/lib/portal/types';
import { Icon } from '../Icon';
import { haptic } from '../ui';
import { localeOf, useLang } from '@/lib/portal/lang';
import styles from './Timeline.module.css';

const KIND_ICON: Record<ActivityKind, IconName> = {
  sent: 'send', drafted: 'pen', found: 'search', booked: 'calendar', replied: 'message', paused: 'pause', system: 'sparkle',
};
const FIRST = 5;

const clock = (iso: string) => new Date(iso).toLocaleTimeString(localeOf(), { hour: 'numeric', minute: '2-digit' });

/** Today's activity, newest first. */
export function Timeline({ items }: { items: Activity[] }) {
  const [all, setAll] = useState(false);
  const { tx, txt } = useLang();

  if (items.length === 0) return <p className={`p-card p-small ${styles.quiet}`}>{tx('Nothing yet today. I’ll log everything here as I go.', 'Nada todavía hoy. Aquí voy anotando todo lo que hago.')}</p>;

  const visible = all ? items : items.slice(0, FIRST);
  return (
    <div className={`p-card ${styles.card}`}>
      <ol className={styles.list}>
        {visible.map((a) => (
          <li key={a.id} className={styles.item} data-kind={a.kind}>
            <time className={styles.time} dateTime={a.at}>{clock(a.at)}</time>
            <span className={styles.dot}><Icon name={KIND_ICON[a.kind]} size={15} stroke={2} /></span>
            <span className={styles.text}>{txt(a.text)}</span>
          </li>
        ))}
      </ol>
      {items.length > FIRST && (
        <button type="button" className={styles.more} onClick={() => { haptic(); setAll(!all); }}>
          {all ? tx('Show less', 'Ver menos') : tx(`Show all ${items.length}`, `Ver los ${items.length}`)}
          <Icon name="chevronDown" size={16} className={all ? styles.flip : undefined} />
        </button>
      )}
    </div>
  );
}
