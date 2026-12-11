'use client';

import { Icon } from '@/components/portal/Icon';
import { Button, Sheet, timeLabel } from '@/components/portal/ui';
import { accountInfo } from '@/lib/portal/catalog';
import { money } from '@/lib/portal/pricing';
import { firstName, statusLine, type Rhythm } from './regularsLogic';
import { useAutosize } from './useAutosize';
import { Ring } from './Ring';
import s from './regulars.module.css';

interface Props {
  rhythm: Rhythm | null;
  open: boolean;
  text: string;
  onText: (text: string) => void;
  onSend: () => void;
  canText: boolean;
  onClose: () => void;
}

export function RegularSheet({ rhythm, open, text, onText, onSend, canText, onClose }: Props) {
  const textRef = useAutosize(text);
  if (!rhythm) return null;
  const c = rhythm.customer;
  const quiet = rhythm.group === 'quiet';
  return (
    <Sheet open={open} onClose={onClose} label={c.name}>
      <div className={s.sheetHead}>
        <Ring rhythm={rhythm} size={84} />
        <div className={s.sheetWho}>
          <h2 className={s.sheetName}>{c.name}</h2>
          <p className={s.sheetStatus} data-late={rhythm.overdue && !rhythm.textedAt}>
            {statusLine(rhythm)}{c.everyDays ? ` · every ${c.everyDays} days` : ''}
          </p>
        </div>
      </div>

      {c.note && <p className={s.note}>{c.note}</p>}

      <dl className={s.stats}>
        <div><dt>Last job</dt><dd>{c.lastJob ? timeLabel(c.lastJob) : '—'}</dd></div>
        <div><dt>Avg ticket</dt><dd>{c.avgTicket ? money(c.avgTicket) : '—'}</dd></div>
        <div><dt>Total spent</dt><dd>{c.totalSpent ? money(c.totalSpent) : '—'}</dd></div>
      </dl>

      {c.sources.length > 0 && (
        <div className={s.apps}>
          <span className={s.appsLabel}>Found in</span>
          {c.sources.map((id) => {
            const info = accountInfo(id);
            return <span key={id} className={s.appChip}><Icon name={info.icon} size={13} />{info.label}</span>;
          })}
        </div>
      )}

      <label className={s.draftLabel} htmlFor="regular-text">
        {quiet ? 'A hello to bring them back, ready for your OK' : 'Your rebook text, ready for your OK'}
      </label>
      <textarea
        id="regular-text"
        ref={textRef}
        className={s.draft}
        value={text}
        rows={3}
        onChange={(e) => onText(e.target.value)}
        disabled={!!rhythm.textedAt}
      />
      <p className={s.draftTo}>
        <Icon name="message" size={14} />From your phone to {firstName(c.name)}{c.phone ? ` · ${c.phone}` : ''}
      </p>

      {rhythm.textedAt ? (
        <p className={s.sentLine}><Icon name="check" size={16} stroke={2.2} />Sent {timeLabel(rhythm.textedAt)}. I’ll tell you when {firstName(c.name)} replies.</p>
      ) : (
        <Button block icon={canText ? 'send' : 'plug'} onClick={onSend} disabled={canText && (!text.trim() || !c.phone)}>
          {canText ? `Send to ${firstName(c.name)}` : 'Connect your texts to send'}
        </Button>
      )}
    </Sheet>
  );
}
