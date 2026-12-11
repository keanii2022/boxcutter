'use client';

import type { CSSProperties, ReactNode } from 'react';
import { Icon } from '@/components/portal/Icon';
import { haptic } from '@/components/portal/ui';
import type { Lead } from '@/lib/portal/types';
import { STATUS_META, dayWord, isDue, openingLine, useHint } from './leadLogic';
import s from './leads.module.css';

export const telHref = (phone: string) => `tel:+1${phone.replace(/\D/g, '')}`;

export function StatusPill({ lead }: { lead: Lead }) {
  if (lead.status === 'new') return <span className={s.pill}>New</span>;
  const meta = STATUS_META[lead.status];
  return (
    <span className={s.pill} data-tone={meta.tone}>
      <Icon name={meta.icon} size={13} stroke={2} />
      {meta.label}
    </span>
  );
}

/** The call-list card: everything needed to dial and read, with the call button as the obvious move. */
export function LeadCard({ lead, index = 0, flicking, dealt, onOpen, onCall, onEmail }: {
  lead: Lead;
  index?: number;
  flicking?: boolean;
  dealt?: boolean;
  onOpen: () => void;
  onCall: () => void;
  onEmail: () => void;
}) {
  const due = isDue(lead);
  return (
    <article className={s.card} data-due={due} data-flick={flicking ?? false} data-dealt={dealt ?? false} style={{ '--i': index } as CSSProperties}>
      <button type="button" className={s.cardMain} onClick={() => { haptic(); onOpen(); }} aria-label={`Open the call script for ${lead.business}`}>
        <span className={s.cardTop}>
          <span className={s.biz}>{lead.business}</span>
          <span className={s.dist}>{lead.distanceMi} mi</span>
        </span>
        <span className={s.person}>{lead.name}</span>
        {due && lead.note ? <span className={s.why}>{lead.note}</span> : <span className={s.why}>{lead.why}</span>}
        <span className={s.meta}>
          {due ? (
            <span className={s.metaWarm}><Icon name="repeat" size={14} />Call back {dayWord(lead.callBackOn!)}</span>
          ) : null}
          <span><Icon name="clock" size={14} />Best time: {lead.bestTime}</span>
        </span>
        <span className={s.opener}><span className={s.openerLabel}>Open with</span>&ldquo;{openingLine(lead)}&rdquo;</span>
      </button>
      <div className={s.cardActions}>
        <a className={s.callBtn} href={telHref(lead.phone)} onClick={() => { haptic(12); onCall(); }}>
          <Icon name="phone" size={18} stroke={2} />
          Call {lead.phone}
        </a>
        <button type="button" className={s.roundBtn} aria-label={`Draft an email to ${lead.name}`} onClick={() => { haptic(); onEmail(); }}>
          <Icon name="mail" size={20} />
        </button>
      </div>
    </article>
  );
}

/** One soft upsell line. Only on the Jack plan, and gone for 30 days once dismissed. */
export function JacquesHint({ id, children }: { id: string; children: ReactNode }) {
  const { show, dismiss } = useHint(id);
  if (!show) return null;
  return (
    <div className={s.hint}>
      <Icon name="sparkle" size={16} />
      <p>{children}</p>
      <button type="button" className={s.hintClose} aria-label="Hide this for a month" onClick={() => { haptic(); dismiss(); }}>
        <Icon name="x" size={16} />
      </button>
    </div>
  );
}
