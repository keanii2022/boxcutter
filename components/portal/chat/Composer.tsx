'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { haptic } from '../ui';
import { Icon } from '../Icon';
import { useLang } from '@/lib/portal/lang';
import styles from './Chat.module.css';

const MAX_LINES = 5;

export function Composer({ onSend, onFocusChange }: { onSend: (text: string) => void; onFocusChange: (focused: boolean) => void }) {
  const [text, setText] = useState('');
  const { tx } = useLang();
  const ref = useRef<HTMLTextAreaElement>(null);
  const ready = text.trim().length > 0;

  // Grow with the text up to five lines, then scroll inside.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    const css = getComputedStyle(el);
    const max = parseFloat(css.lineHeight) * MAX_LINES + parseFloat(css.paddingTop) + parseFloat(css.paddingBottom);
    el.style.height = `${Math.min(el.scrollHeight, max)}px`;
  }, [text]);

  const send = () => {
    if (!ready) return;
    haptic(10);
    onSend(text.trim());
    setText('');
    ref.current?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
    // Phones keep Enter as a new line (like Messages); the send button sends there.
    if (!matchMedia('(pointer: fine)').matches) return;
    e.preventDefault();
    send();
  };

  return (
    <form className={styles.composer} onSubmit={(e) => { e.preventDefault(); send(); }}>
      <textarea
        ref={ref}
        className={styles.input}
        rows={1}
        value={text}
        placeholder={tx('Message Jack', 'Escríbele a Jack')}
        aria-label={tx('Message Jack', 'Escríbele a Jack')}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
        onFocus={() => onFocusChange(true)}
        onBlur={() => onFocusChange(false)}
      />
      <button
        type="submit"
        className={styles.send}
        aria-label={tx('Send', 'Enviar')}
        disabled={!ready}
        // Keep the keyboard up when tapping send on a phone.
        onPointerDown={(e) => e.preventDefault()}
      >
        <Icon name="arrowRight" size={19} stroke={2.2} className={styles.sendIcon} />
      </button>
    </form>
  );
}
