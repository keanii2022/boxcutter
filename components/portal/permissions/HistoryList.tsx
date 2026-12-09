'use client';

import { useState } from 'react';
import { Section } from '../ui';
import type { HistoryEvent } from '@/lib/portal/types';
import s from './Permissions.module.css';

const FIRST = 6;
const WHO: Record<HistoryEvent['who'], string> = { you: 'You', Keani: 'Keani', Jack: 'Jack' };

const dateLabel = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ', ' +
  new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

export function HistoryList({ events }: { events: HistoryEvent[] }) {
  const [all, setAll] = useState(false);
  const newestFirst = [...events].sort((a, b) => b.at.localeCompare(a.at));
  const shown = all ? newestFirst : newestFirst.slice(0, FIRST);

  return (
    <Section title="History">
      <p className={`p-small ${s.historyNote}`}>Both you and Keani see this.</p>
      <ul className="p-list">
        {shown.map((event) => (
          <li key={event.id} className={s.event}>
            <span className={s.avatar} data-who={event.who} aria-hidden="true">{WHO[event.who][0]}</span>
            <div className={s.eventMain}>
              <p className={s.eventText}>{event.text}</p>
              <p className={s.eventMeta}>{WHO[event.who]} · {dateLabel(event.at)}</p>
            </div>
          </li>
        ))}
      </ul>
      {newestFirst.length > FIRST && (
        <button type="button" className={s.showAll} onClick={() => setAll(!all)}>
          {all ? 'Show less' : `Show all ${newestFirst.length}`}
        </button>
      )}
    </Section>
  );
}
