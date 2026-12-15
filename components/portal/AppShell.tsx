'use client';

// The frame around the four tabs: header (brand, Jack's status, 24/7 help) and the tab bar.
// Help is on every screen. Jack's tab and status pill show only where Jack actually runs (see access.ts).
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { usePortal } from '@/lib/portal/store';
import { jackChats, jackRuns } from '@/lib/portal/access';
import { useLang } from '@/lib/portal/lang';
import { Icon } from './Icon';
import { haptic } from './ui';
import { SupportSheet } from './support/SupportSheet';
import { HubSounds } from './sound/HubSounds';
import type { IconName } from '@/lib/portal/types';

const TABS: { href: string; label: string; es: string; icon: IconName }[] = [
  { href: '/portal', label: 'Home', es: 'Inicio', icon: 'home' },
  { href: '/portal/desk', label: 'Desk', es: 'Escritorio', icon: 'grid' },
  { href: '/portal/chat', label: 'Jack', es: 'Jack', icon: 'chat' },
  { href: '/portal/account', label: 'Account', es: 'Cuenta', icon: 'user' },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { state } = usePortal();
  const { tx } = useLang();
  const path = usePathname();
  const [helpOpen, setHelpOpen] = useState(false);
  const waiting = state.drafts.filter((d) => d.status === 'waiting').length + state.desk.missedCalls.filter((c) => !c.textedBack).length;

  // Nothing he can read yet means nothing to work on, so the pill shouldn't claim he's working.
  const runs = jackRuns(state);
  const tabs = jackChats(state) ? TABS : TABS.filter((tab) => tab.href !== '/portal/chat');
  const settingUp = !state.paused && !state.connections.some((c) => c.status === 'connected');

  const activeTab = (href: string) =>
    href === '/portal' ? path === '/portal' : path.startsWith(href) || (href === '/portal/account' && /\/portal\/(connect|permissions)/.test(path));

  return (
    <>
      <header className="p-header">
        <div className="p-header-inner">
          <Link href="/portal" className="p-brand" onClick={() => haptic()}>
            <span className="p-brand-mark"><Icon name="box" size={16} stroke={2} /></span>
            BoxCutter
          </Link>
          <div className="p-header-actions">
            {runs && <Link href={settingUp ? '/portal/connect' : '/portal'} className="p-status-pill" data-paused={state.paused} data-setup={settingUp || undefined} aria-label={state.paused ? tx('Jack is paused', 'Jack está en pausa') : settingUp ? tx('Jack is getting set up', 'Jack se está preparando') : tx('Jack is working', 'Jack está trabajando')}>
              <span className="p-dot" />
              {state.paused ? tx('Paused', 'En pausa') : settingUp ? tx('Setting up', 'Preparando') : tx('Working', 'Trabajando')}
            </Link>}
            <button type="button" className="p-icon-btn" aria-label={tx('Get help, any time', 'Pide ayuda, a cualquier hora')} onClick={() => { haptic(); setHelpOpen(true); }}>
              <Icon name="lifebuoy" size={20} />
            </button>
          </div>
        </div>
      </header>

      {children}

      <nav className="p-tabbar" aria-label="Portal">
        <div className="p-tabbar-inner">
          {tabs.map((tab) => (
            <Link key={tab.href} href={tab.href} className="p-tab" aria-current={activeTab(tab.href) ? 'page' : undefined} onClick={() => haptic()}>
              <Icon name={tab.icon} size={24} stroke={activeTab(tab.href) ? 2 : 1.75} />
              {tx(tab.label, tab.es)}
              {tab.href === '/portal' && waiting > 0 && <span className="p-tab-dot">{waiting}</span>}
            </Link>
          ))}
        </div>
      </nav>

      <SupportSheet open={helpOpen} onClose={() => setHelpOpen(false)} />
      <HubSounds />
    </>
  );
}
