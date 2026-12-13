'use client';

// The free tools render inside the portal desk and on the public /tools pages; links between them follow
// whichever one they're mounted under.
import { createContext, useContext, type ReactNode } from 'react';

const DeskBaseContext = createContext('/portal/desk');

export function DeskBase({ base, children }: { base: string; children: ReactNode }) {
  return <DeskBaseContext.Provider value={base}>{children}</DeskBaseContext.Provider>;
}

/** `/portal/desk/quote` in the portal, `/tools/quote` on the public pages. Accepts either form. */
export function useDeskHref() {
  const base = useContext(DeskBaseContext);
  return (href = '') => {
    const rest = href.startsWith('/portal/desk') ? href.slice('/portal/desk'.length) : href;
    return base + rest;
  };
}

export function useIsPublicTools() {
  return useContext(DeskBaseContext) !== '/portal/desk';
}
