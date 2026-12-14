'use client';

// English or Spanish for the portal and the free tools. The choice comes from ?lang=es (the site's
// Log in link carries it when the site is in Spanish), then the saved choice, then the phone's language, and the
// switch in Account changes it. Module-level so screens, helpers and stored text all agree.
import { useEffect, useMemo, useSyncExternalStore } from 'react';

export type Lang = 'en' | 'es';

/**
 * Text that ships in both languages: demo data, built-in templates, lines the app writes into history.
 * A plain string is the owner's own words (or a customer's) and shows as typed in either language.
 */
export type Txt = string | { en: string; es: string };

const STORAGE_KEY = 'bc-lang';
const listeners = new Set<() => void>();
let current: Lang | null = null;

function startingLang(): Lang {
  const asked = new URLSearchParams(location.search).get('lang');
  if (asked === 'es' || asked === 'en') {
    try { localStorage.setItem(STORAGE_KEY, asked); } catch {}
    return asked;
  }
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'es' || saved === 'en') return saved;
  } catch {}
  // Someone who lands straight on a tool link has no switch in view, so a Spanish phone gets Spanish.
  return navigator.languages?.some((l) => l.toLowerCase().startsWith('es')) ? 'es' : 'en';
}

/** The current language, for code outside React (helpers, event handlers, stored text). */
export function getLang(): Lang {
  if (typeof window === 'undefined') return 'en';
  return (current ??= startingLang());
}

export function setLang(next: Lang) {
  if (next === getLang()) return;
  current = next;
  try { localStorage.setItem(STORAGE_KEY, next); } catch {}
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** A line in the current language, for code outside React. In components use useLang().tx so the screen re-renders on a switch. */
export const tr = (en: string, es: string) => (getLang() === 'es' ? es : en);

/** Shows a Txt in a language; a plain string comes back as is. */
export function txt(text: Txt | null | undefined, lang: Lang = getLang()): string {
  if (text == null) return '';
  return typeof text === 'string' ? text : text[lang] ?? text.en;
}

/** Both languages of a line, for text the app stores (history, activity, drafts it writes). */
export const both = (en: string, es: string): Txt => ({ en, es });

export const localeOf = (lang: Lang = getLang()) => (lang === 'es' ? 'es-US' : 'en-US');

export function useLang() {
  // The server always renders English; a Spanish visitor flips right after load.
  const lang = useSyncExternalStore(subscribe, getLang, () => 'en' as Lang);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  return useMemo(
    () => ({
      lang,
      setLang,
      /** The English or Spanish line for the current language. */
      tx: (en: string, es: string) => (lang === 'es' ? es : en),
      txt: (text: Txt | null | undefined) => txt(text, lang),
      locale: localeOf(lang),
    }),
    [lang],
  );
}
