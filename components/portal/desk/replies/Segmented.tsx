'use client';

import { haptic } from '@/components/portal/ui';
import s from './Replies.module.css';

export function Segmented<T extends string>({ label, options, value, onChange }: { label: string; options: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className={s.segmented} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={o.id === value} onClick={() => { haptic(); onChange(o.id); }}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
