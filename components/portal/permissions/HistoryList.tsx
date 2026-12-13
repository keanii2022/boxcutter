'use client';

import { useState } from 'react';
import { Section } from '../ui';
import type { HistoryEvent } from '@/lib/portal/types';
import { localeOf, useLang } from '@/lib/portal/lang';
import s from './Permissions.module.css';

const FIRST = 6;
const WHO: Record<HistoryEvent['who'], [string, string]> = { you: ['You', 'Tú'], Keani: ['Keani', 'Keani'], Jack: ['Jack', 'Jack'] };

const dateLabel = (iso: string) =>
  new Date(iso).toLocaleDateString(localeOf(), { month: 'short', day: 'numeric' }) + ', ' +
  new Date(iso).toLocaleTimeString(localeOf(), { hour: 'numeric', minute: '2-digit' });

export function HistoryList({ events }: { events: HistoryEvent[] }) {
  const [all, setAll] = useState(false);
  const { tx, txt } = useLang();
  const newestFirst = [...events].sort((a, b) => b.at.localeCompare(a.at));
  const shown = all ? newestFirst : newestFirst.slice(0, FIRST);

  return (
    <Section title={tx('History', 'Historial')}>
      <p className={`p-small ${s.historyNote}`}>{tx('Both you and Keani see this.', 'Tú y Keani ven esto.')}</p>
      <ul className="p-list">
        {shown.map((event) => (
          <li key={event.id} className={s.event}>
            <span className={s.avatar} data-who={event.who} aria-hidden="true">{tx(...WHO[event.who])[0]}</span>
            <div className={s.eventMain}>
              <p className={s.eventText}>{txt(event.text)}</p>
              <p className={s.eventMeta}>{tx(...WHO[event.who])} · {dateLabel(event.at)}</p>
            </div>
          </li>
        ))}
      </ul>
      {newestFirst.length > FIRST && (
        <button type="button" className={s.showAll} onClick={() => setAll(!all)}>
          {all ? tx('Show less', 'Ver menos') : tx(`Show all ${newestFirst.length}`, `Ver los ${newestFirst.length}`)}
        </button>
      )}
    </Section>
  );
}
