'use client';

// The frame around the four tabs: header (brand, Jack's status, 24/7 help) and the tab bar.
// Help and Pause are on every screen so stopping Jack is never more than one tap away.
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { usePortal } from '@/lib/portal/store';
import { Icon } from './Icon';
import { haptic } from './ui';
import { SupportSheet } from './support/SupportSheet';
import type { IconName } from '@/lib/portal/types';

const TABS: { href: string; label: string; icon: IconName }[] = [
  { href: '/portal', label: 'Home', icon: 'home' },
  { href: '/portal/desk', label: 'Desk', icon: 'grid' },
  { href: '/portal/chat', label: 'Jack', icon: 'chat' },
  { href: '/portal/account', label: 'Account', icon: 'user' },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { state } = usePortal();
  const path = usePathname();
  const [helpOpen, setHelpOpen] = useState(false);
  const router = useRouter();
  useEffect(() => {
    if (state.signedOut) router.replace('/portal/sign-in');
  }, [state.signedOut, router]);
  const waiting = state.drafts.filter((d) => d.status === 'waiting').length + state.desk.missedCalls.filter((c) => !c.textedBack).length;

  // Nothing he can read yet means nothing to work on, so the pill shouldn't claim he's working.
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
            <Link href={settingUp ? '/portal/connect' : '/portal'} className="p-status-pill" data-paused={state.paused} data-setup={settingUp || undefined} aria-label={state.paused ? 'Jack is paused' : settingUp ? 'Jack is getting set up' : 'Jack is working'}>
              <span className="p-dot" />
              {state.paused ? 'Paused' : settingUp ? 'Setting up' : 'Working'}
            </Link>
            <button type="button" className="p-icon-btn" aria-label="Get help, any time" onClick={() => { haptic(); setHelpOpen(true); }}>
              <Icon name="lifebuoy" size={20} />
            </button>
          </div>
        </div>
      </header>

      {children}

      <nav className="p-tabbar" aria-label="Portal">
        <div className="p-tabbar-inner">
          {TABS.map((tab) => (
            <Link key={tab.href} href={tab.href} className="p-tab" aria-current={activeTab(tab.href) ? 'page' : undefined} onClick={() => haptic()}>
              <Icon name={tab.icon} size={24} stroke={activeTab(tab.href) ? 2 : 1.75} />
              {tab.label}
              {tab.href === '/portal' && waiting > 0 && <span className="p-tab-dot">{waiting}</span>}
            </Link>
          ))}
        </div>
      </nav>

      <SupportSheet open={helpOpen} onClose={() => setHelpOpen(false)} />
    </>
  );
}
