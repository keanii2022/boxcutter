import type { Metadata, Viewport } from 'next';
import { PortalProvider } from '@/lib/portal/store';
import { ToastProvider } from '@/components/portal/ui';
import { SignInGate } from '@/components/portal/SignInGate';
import './portal.css';

export const metadata: Metadata = {
  title: 'BoxCutter',
  description: 'Your Jack: what needs you, what he did, and a pause switch.',
  robots: { index: false, follow: false },
  manifest: '/portal/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'BoxCutter', statusBarStyle: 'black-translucent' },
  // iPhones turn phone numbers, dates and addresses into links by rewriting the page, which breaks React's
  // match with the server HTML. The portal links its own phone numbers.
  formatDetection: { telephone: false, date: false, email: false, address: false },
};

export const viewport: Viewport = {
  themeColor: '#07080b',
  colorScheme: 'dark',
  viewportFit: 'cover',
};

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="p-app">
      <PortalProvider>
        <ToastProvider><SignInGate>{children}</SignInGate></ToastProvider>
      </PortalProvider>
    </div>
  );
}
