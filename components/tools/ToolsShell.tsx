'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { DeskBase } from '@/components/portal/desk/DeskBase';
import { Icon } from '@/components/portal/Icon';
import { haptic, ToastProvider } from '@/components/portal/ui';
import { PortalProvider } from '@/lib/portal/store';
import { blankToolsState, TOOLS_KEY } from '@/lib/portal/tools/publicTools';

export function ToolsShell({ children }: { children: ReactNode }) {
  const onHub = usePathname() === '/tools';
  return (
    <PortalProvider storageKey={TOOLS_KEY} seed={blankToolsState}>
      <ToastProvider>
        <DeskBase base="/tools">
          <header className="p-header">
            <div className="p-header-inner" style={{ maxWidth: 980 }}>
              <Link href={onHub ? '/' : '/tools'} className="p-brand" onClick={() => haptic()}>
                <span className="p-brand-mark"><Icon name="box" size={16} stroke={2} /></span>
                BoxCutter
              </Link>
              <div className="p-header-actions">
                <span className="p-status-pill" data-tools="">Free tools</span>
              </div>
            </div>
          </header>
          {children}
        </DeskBase>
      </ToastProvider>
    </PortalProvider>
  );
}
