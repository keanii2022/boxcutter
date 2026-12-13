'use client';

import { useEffect, useRef, useState } from 'react';
import { haptic } from '../ui';
import { Icon } from '../Icon';
import type { ChatMessage } from '@/lib/portal/types';
import { useLang } from '@/lib/portal/lang';
import styles from './Chat.module.css';

const LONG_PRESS_MS = 420;
/** Room the menu needs above a bubble; any less and it would be clipped by the top of the thread. */
const MENU_ROOM = 64;

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function Bubble({ message, last, fresh, onCopied }: { message: ChatMessage; last: boolean; fresh: boolean; onCopied: (ok: boolean) => void }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const { tx } = useLang();
  const [menuByKeyboard, setMenuByKeyboard] = useState(false);
  const [menuBelow, setMenuBelow] = useState(false);
  const pressTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const wrapRef = useRef<HTMLDivElement>(null);
  const fromJack = message.from === 'jack';

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: Event) => { if (!wrapRef.current?.contains(e.target as Node)) setMenuOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuOpen(false); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', onKey); };
  }, [menuOpen]);

  const openMenu = (byKeyboard = false) => {
    haptic(12);
    const wrap = wrapRef.current;
    const scroller = wrap?.closest('[data-chat-scroller]');
    if (wrap && scroller) setMenuBelow(wrap.getBoundingClientRect().top - scroller.getBoundingClientRect().top < MENU_ROOM);
    setMenuByKeyboard(byKeyboard);
    setMenuOpen(true);
  };
  const cancelPress = () => clearTimeout(pressTimer.current);

  const copy = async () => {
    setMenuOpen(false);
    onCopied(await copyText(message.text));
  };

  const pressProps = fromJack
    ? {
        tabIndex: 0,
        'aria-haspopup': 'menu' as const,
        'aria-label': tx(`Jack: ${message.text}. Press Enter for options.`, `Jack: ${message.text}. Presiona Enter para ver opciones.`),
        onPointerDown: (e: React.PointerEvent) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          // Don't steal focus from the composer: the keyboard dropping mid-press moves the layout under the finger.
          if (e.pointerType !== 'mouse') e.preventDefault();
          pressTimer.current = setTimeout(() => openMenu(), LONG_PRESS_MS);
        },
        onPointerUp: cancelPress,
        onPointerLeave: cancelPress,
        onPointerCancel: cancelPress,
        onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); cancelPress(); openMenu(); },
        onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openMenu(true); } },
      }
    : {};

  return (
    <div ref={wrapRef} className={styles.bubbleWrap} data-from={message.from} data-fresh={fresh || undefined}>
      <div className={styles.bubble} data-from={message.from} data-tail={last || undefined} data-held={menuOpen || undefined} {...pressProps}>
        {message.text}
      </div>
      {menuOpen && (
        <div className={styles.bubbleMenu} role="menu" data-below={menuBelow || undefined}>
          {/* Focus only moves for keyboard users; on a phone it would drop the keyboard mid-press. */}
          <button type="button" role="menuitem" autoFocus={menuByKeyboard} onPointerDown={(e) => e.preventDefault()} onClick={copy}>
            <Icon name="copy" size={16} />
            {tx('Copy', 'Copiar')}
          </button>
        </div>
      )}
    </div>
  );
}
