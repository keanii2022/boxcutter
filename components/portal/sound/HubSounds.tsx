'use client';

// One listener gives every button, link, chip and switch in the portal and free tools its sound, so
// screens don't each have to wire it. Elements inside [data-own-sound] (the desk shelf) play their own.
import { useEffect } from 'react';
import { uiSfx, wakeAmbient } from '@/components/portal/desk/shelf/sfx';

function soundFor(el: Element) {
  if (el.closest('[data-own-sound]') || (el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') return;
  // Read in the capture phase, before React flips it, so "aria-checked=false" means it's turning on.
  if (el.getAttribute('role') === 'switch') return uiSfx.switchTo(el.getAttribute('aria-checked') !== 'true');
  if (el.classList.contains('p-tab')) {
    const tabs = [...(el.parentElement?.children ?? [])];
    return uiSfx.tab(Math.max(0, tabs.indexOf(el)));
  }
  if (el.classList.contains('p-chip') || el.classList.contains('p-pick')) return uiSfx.pop(el.getAttribute('aria-pressed') !== 'true');
  if (el.classList.contains('p-btn--primary')) return uiSfx.boop();
  uiSfx.tap();
}

export function HubSounds() {
  useEffect(() => {
    const onDown = () => wakeAmbient();
    const onClick = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest('button, a, [role="switch"], [role="button"]');
      if (el) soundFor(el);
    };
    document.addEventListener('pointerdown', onDown, { capture: true, passive: true });
    document.addEventListener('click', onClick, { capture: true });
    return () => {
      document.removeEventListener('pointerdown', onDown, { capture: true });
      document.removeEventListener('click', onClick, { capture: true });
    };
  }, []);
  return null;
}
