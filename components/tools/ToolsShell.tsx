'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { DeskBase } from '@/components/portal/desk/DeskBase';
import { Icon } from '@/components/portal/Icon';
import { haptic, ToastProvider } from '@/components/portal/ui';
import { HubSounds } from '@/components/portal/sound/HubSounds';
import { SavedHereNote } from '@/components/tools/SavedHereNote';
import { useLang } from '@/lib/portal/lang';
import { PortalProvider } from '@/lib/portal/store';
import { blankToolsState, TOOLS_KEY } from '@/lib/portal/tools/publicTools';
import { LegalLinks } from './LegalLinks';

export function ToolsShell({ children }: { children: ReactNode }) {
  const onHub = usePathname() === '/tools';
  const { tx, lang } = useLang();
  const brand = (
    <>
      <span className="p-brand-mark"><Icon name="box" size={16} stroke={2} /></span>
      BoxCutter
    </>
  );
  return (
    <PortalProvider storageKey={TOOLS_KEY} seed={blankToolsState}>
      <ToastProvider>
        <DeskBase base="/tools">
          <header className="p-header">
            <div className="p-header-inner" style={{ maxWidth: 980 }}>
              {onHub ? (
                // The home page is plain HTML outside the Next app: a Link would prefetch it and log a 404.
                <a href={lang === 'es' ? '/?lang=es' : '/'} className="p-brand" onClick={() => haptic()}>{brand}</a>
              ) : (
                <Link href="/tools" className="p-brand" onClick={() => haptic()}>{brand}</Link>
              )}
              <div className="p-header-actions">
                <span className="p-status-pill" data-tools="">{tx('Free tools', 'Herramientas gratis')}</span>
              </div>
            </div>
          </header>
          {children}
          <SavedHereNote onHub={onHub} />
          <LegalLinks />
          <HubSounds />
        </DeskBase>
      </ToastProvider>
    </PortalProvider>
  );
}
