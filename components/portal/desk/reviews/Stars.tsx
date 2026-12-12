import { useLang } from '@/lib/portal/lang';
import s from './reviews.module.css';

const STAR = 'M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z';

/** Five stars filled to the rating; `animate` fills them in one by one. */
export function Stars({ value, size = 16, animate = false, label }: { value: number; size?: number; animate?: boolean; label?: string }) {
  const { tx } = useLang();
  return (
    <span className={s.stars} data-animate={animate} role="img" aria-label={label ?? tx(`${value} out of 5 stars`, `${value} de 5 estrellas`)}>
      {[0, 1, 2, 3, 4].map((i) => {
        const fill = Math.min(Math.max(value - i, 0), 1);
        return (
          <span key={i} className={s.star} style={{ width: size, height: size, '--fill': `${fill * 100}%`, '--i': i } as React.CSSProperties}>
            <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true"><path d={STAR} className={s.starBase} /></svg>
            <span className={s.starFill}>
              <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true"><path d={STAR} /></svg>
            </span>
          </span>
        );
      })}
    </span>
  );
}
