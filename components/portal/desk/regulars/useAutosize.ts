import { useCallback, useLayoutEffect, useRef } from 'react';

function fit(el: HTMLTextAreaElement) {
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight + 2}px`;
}

/** Grows a textarea to fit its text so a prepared message is never cut off. Sizes on mount and on every edit. */
export function useAutosize(value: string) {
  const ref = useRef<HTMLTextAreaElement | null>(null);
  useLayoutEffect(() => { if (ref.current) fit(ref.current); }, [value]);
  return useCallback((el: HTMLTextAreaElement | null) => {
    ref.current = el;
    if (el) fit(el);
  }, []);
}
