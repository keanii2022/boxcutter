'use client';

import { useRef, type ClipboardEvent, type KeyboardEvent } from 'react';
import { haptic } from '../ui';
import { useLang } from '@/lib/portal/lang';
import styles from './CodeInput.module.css';

export const CODE_LENGTH = 6;

/** Six one-digit boxes. Typing moves forward, Backspace moves back, pasting fills them all. */
export function CodeInput({ digits, onChange, invalid }: { digits: string[]; onChange: (digits: string[]) => void; invalid?: boolean }) {
  const { tx } = useLang();
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  const focusBox = (i: number) => boxes.current[Math.max(0, Math.min(CODE_LENGTH - 1, i))]?.focus();

  const fillFrom = (start: number, incoming: string) => {
    const next = [...digits];
    const chars = incoming.slice(0, CODE_LENGTH - start).split('');
    chars.forEach((c, k) => { next[start + k] = c; });
    onChange(next);
    focusBox(start + chars.length);
  };

  const onInput = (i: number, raw: string) => {
    let typed = raw.replace(/\D/g, '');
    if (!typed) return;
    // If the old digit wasn't selected, the browser hands back old + new; keep just the new one.
    if (typed.length === 2 && digits[i] && typed.includes(digits[i])) typed = typed.replace(digits[i], '') || typed[1];
    haptic(5);
    // A whole code arriving in one box is iOS autofill (one-time-code) or a paste.
    fillFrom(typed.length >= CODE_LENGTH ? 0 : i, typed);
  };

  const onKeyDown = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      e.preventDefault();
      const next = [...digits];
      if (digits[i]) {
        next[i] = '';
      } else if (i > 0) {
        next[i - 1] = '';
        focusBox(i - 1);
      }
      onChange(next);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      focusBox(i - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      focusBox(i + 1);
    }
  };

  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '');
    if (!pasted) return;
    e.preventDefault();
    fillFrom(0, pasted);
  };

  return (
    <div className={styles.row} data-invalid={invalid || undefined} role="group" aria-label={tx('6-digit code', 'Código de 6 dígitos')}>
      {digits.map((digit, i) => (
        <input
          key={i}
          ref={(el) => { boxes.current[i] = el; }}
          className={styles.box}
          data-filled={digit ? true : undefined}
          value={digit}
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          autoFocus={i === 0}
          aria-label={tx(`Digit ${i + 1} of ${CODE_LENGTH}`, `Dígito ${i + 1} de ${CODE_LENGTH}`)}
          onFocus={(e) => e.target.select()}
          onChange={(e) => onInput(i, e.target.value)}
          onKeyDown={(e) => onKeyDown(i, e)}
          onPaste={onPaste}
        />
      ))}
    </div>
  );
}
