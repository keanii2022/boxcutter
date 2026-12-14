'use client';

import { useSyncExternalStore, type ReactNode } from 'react';
import { Icon } from '@/components/portal/Icon';
import { haptic } from '@/components/portal/ui';
import { useLang } from '@/lib/portal/lang';
import s from './JackOrMe.module.css';

export type FreeTool = 'quote' | 'review-card' | 'idea' | 'replies';

const CHANGE_EVENT = 'bc-jack-or-me';
const keyOf = (tool: FreeTool) => `bc-tools-myself:${tool}`;
// Private browsing can make localStorage throw; the choice still holds for this visit.
const sessionPicks = new Set<FreeTool>();

function readMyself(tool: FreeTool): boolean {
  try {
    return localStorage.getItem(keyOf(tool)) === '1' || sessionPicks.has(tool);
  } catch {
    return sessionPicks.has(tool);
  }
}

function writeMyself(tool: FreeTool, myself: boolean) {
  if (myself) sessionPicks.add(tool);
  else sessionPicks.delete(tool);
  try {
    if (myself) localStorage.setItem(keyOf(tool), '1');
    else localStorage.removeItem(keyOf(tool));
  } catch {}
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

/**
 * Before a free tool: hand it to Jack or do it by hand. Doing it yourself is remembered per tool,
 * so returning visitors go straight in.
 */
export function JackOrMe({ tool, children }: { tool: FreeTool; children: ReactNode }) {
  const { tx } = useLang();
  // null on the server: the choice is unknown until localStorage is read, so nothing flashes.
  const myself = useSyncExternalStore(subscribe, () => readMyself(tool), () => null);

  if (myself === null) return null;

  if (myself) {
    return (
      <div className={s.withTool}>
        <div className={s.backBar}>
          <button
            type="button"
            className={s.back}
            onClick={() => {
              haptic();
              writeMyself(tool, false);
            }}
          >
            {tx('Want Jack to do it?', '¿Quieres que lo haga Jack?')}
          </button>
        </div>
        {children}
      </div>
    );
  }

  const jackLine = {
    quote: tx(
      'Jack sends quotes for you and follows up, so jobs don’t slip away.',
      'Jack manda tus cotizaciones y les da seguimiento, para que no se te escapen trabajos.',
    ),
    'review-card': tx(
      'Jack asks every customer for a review, so you don’t have to remember.',
      'Jack le pide una reseña a cada cliente, para que tú no tengas que acordarte.',
    ),
    idea: tx(
      'Jack helps you launch it and handles the day-to-day while you get started.',
      'Jack te ayuda a lanzarlo y se encarga del día a día mientras arrancas.',
    ),
    replies: tx(
      'Jack answers your texts every day, so you never copy and paste again.',
      'Jack contesta tus mensajes todos los días, sin copiar y pegar.',
    ),
  }[tool];

  return (
    <main className={`p-screen ${s.screen}`}>
      <span className="p-eyebrow">{tx('Free tool', 'Herramienta gratis')}</span>
      <h1 className={s.title}>{tx('How do you want to do this?', '¿Cómo quieres hacerlo?')}</h1>
      <p className={s.lede}>
        {tx('Either way works. You can always do it by hand.', 'Cualquiera de las dos funciona. Siempre puedes hacerlo a mano.')}
      </p>
      <div className={s.choices}>
        <button
          type="button"
          className={s.me}
          onClick={() => {
            haptic();
            writeMyself(tool, true);
          }}
        >
          <span className={s.choiceName}>
            {tx('I’ll do this myself', 'Lo hago yo')}
            <Icon name="arrowRight" size={18} stroke={2.2} />
          </span>
          <span className={s.choiceLine}>{tx('Free, right here.', 'Gratis, aquí mismo.')}</span>
        </button>
        {/* Signing in leads into the setup questions and the plan page, which is where Jack gets hired. */}
        <a href="/portal/sign-in" className={s.jack} onClick={() => haptic()}>
          <span className={s.choiceName}>
            {tx('Or let Jack do it for you', 'O deja que Jack lo haga por ti')}
            <Icon name="arrowRight" size={15} stroke={2} />
          </span>
          <span className={s.choiceLine}>{jackLine}</span>
        </a>
      </div>
    </main>
  );
}
