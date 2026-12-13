'use client';

import { Icon } from '@/components/portal/Icon';
import { Button, Sheet, timeLabel } from '@/components/portal/ui';
import { accountInfo } from '@/lib/portal/catalog';
import { money } from '@/lib/portal/pricing';
import { firstName, statusLine, type Rhythm } from './regularsLogic';
import { useAutosize } from './useAutosize';
import { Ring } from './Ring';
import { useLang } from '@/lib/portal/lang';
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
  const { tx } = useLang();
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
            {statusLine(rhythm)}{c.everyDays ? tx(` · every ${c.everyDays} days`, ` · cada ${c.everyDays} días`) : ''}
          </p>
        </div>
      </div>

      {c.note && <p className={s.note}>{c.note}</p>}

      <dl className={s.stats}>
        <div><dt>{tx('Last job', 'Último trabajo')}</dt><dd>{c.lastJob ? timeLabel(c.lastJob) : '—'}</dd></div>
        <div><dt>{tx('Avg ticket', 'Promedio')}</dt><dd>{c.avgTicket ? money(c.avgTicket) : '—'}</dd></div>
        <div><dt>{tx('Total spent', 'Total gastado')}</dt><dd>{c.totalSpent ? money(c.totalSpent) : '—'}</dd></div>
      </dl>

      {c.sources.length > 0 && (
        <div className={s.apps}>
          <span className={s.appsLabel}>{tx('Found in', 'Encontrado en')}</span>
          {c.sources.map((id) => {
            const info = accountInfo(id);
            return <span key={id} className={s.appChip}><Icon name={info.icon} size={13} />{info.label}</span>;
          })}
        </div>
      )}

      <label className={s.draftLabel} htmlFor="regular-text">
        {quiet
          ? tx('A hello to bring them back, ready for your OK', 'Un saludo para que regresen, listo para tu OK')
          : tx('Your rebook text, ready for your OK', 'Tu mensaje para volver a reservar, listo para tu OK')}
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
        <Icon name="message" size={14} />{tx(`From your phone to ${firstName(c.name)}`, `Desde tu teléfono a ${firstName(c.name)}`)}{c.phone ? ` · ${c.phone}` : ''}
      </p>

      {rhythm.textedAt ? (
        <p className={s.sentLine}><Icon name="check" size={16} stroke={2.2} />
          {tx(
            `Sent ${timeLabel(rhythm.textedAt)}. I’ll tell you when ${firstName(c.name)} replies.`,
            `Enviado ${timeLabel(rhythm.textedAt)}. Te aviso cuando ${firstName(c.name)} responda.`,
          )}
        </p>
      ) : (
        <Button block icon={canText ? 'send' : 'plug'} onClick={onSend} disabled={canText && (!text.trim() || !c.phone)}>
          {canText ? tx(`Send to ${firstName(c.name)}`, `Enviar a ${firstName(c.name)}`) : tx('Connect your texts to send', 'Conecta tus mensajes para enviar')}
        </Button>
      )}
    </Sheet>
  );
}
