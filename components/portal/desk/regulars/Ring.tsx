import { Icon } from '@/components/portal/Icon';
import { initials, ringColor, type Rhythm } from './regularsLogic';
import s from './regulars.module.css';

/** A regular's rhythm: the ring fills from their last job to their usual gap. */
export function Ring({ rhythm, size = 68, index = 0 }: { rhythm: Rhythm; size?: number; index?: number }) {
  const stroke = size > 80 ? 6 : 5;
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  const fill = rhythm.textedAt ? 1 : rhythm.progress;
  const style = { '--len': length, '--ring': ringColor(rhythm), '--i': index, width: size, height: size } as React.CSSProperties;
  return (
    <span className={s.ring} style={style} data-overdue={rhythm.overdue && !rhythm.textedAt} data-quiet={rhythm.group === 'quiet' && !rhythm.textedAt}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden="true">
        <circle className={s.ringTrack} cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} />
        <circle
          className={s.ringFill}
          cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke}
          strokeDasharray={length}
          strokeDashoffset={length * (1 - fill)}
        />
      </svg>
      <span className={s.ringCore} style={{ fontSize: size * 0.27 }}>
        {rhythm.textedAt ? <Icon name="check" size={size * 0.36} stroke={2.4} /> : initials(rhythm.customer.name)}
      </span>
    </span>
  );
}
