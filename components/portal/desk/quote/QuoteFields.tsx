import { useLang } from '@/lib/portal/lang';
import s from './Quote.module.css';

export function Counter({ length, max }: { length: number; max: number }) {
  if (length < max * 0.85) return null;
  return <span className={s.counter} aria-live="polite">{length}/{max}</span>;
}

export function TextField({ label, value, onChange, placeholder, max, type = 'text', inputMode, autoCapitalize = 'off', optional, counter }: {
  label: string; value: string; onChange: (v: string) => void; placeholder: string; max: number;
  type?: string; inputMode?: 'tel' | 'email' | 'text'; autoCapitalize?: string; optional?: boolean; counter?: boolean;
}) {
  const { tx } = useLang();
  return (
    <label className={s.field}>
      <span className={s.fieldLabel}>{label}{optional && <span className={s.optional}> · {tx('optional', 'opcional')}</span>}</span>
      <input
        className="p-field"
        type={type}
        value={value}
        placeholder={placeholder}
        maxLength={max}
        inputMode={inputMode}
        autoCapitalize={autoCapitalize}
        autoComplete="off"
        onChange={(e) => onChange(e.target.value)}
      />
      {counter && <Counter length={value.length} max={max} />}
    </label>
  );
}
