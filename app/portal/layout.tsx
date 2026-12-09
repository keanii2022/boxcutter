import type { Metadata, Viewport } from 'next';
import { PortalProvider } from '@/lib/portal/store';
import { ToastProvider } from '@/components/portal/ui';
import './portal.css';

export const metadata: Metadata = {
  title: 'BoxCutter',
  description: 'Your Jack: what needs you, what he did, and a pause switch.',
  robots: { index: false, follow: false },
  manifest: '/portal/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'BoxCutter', statusBarStyle: 'black-translucent' },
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
        <ToastProvider>{children}</ToastProvider>
      </PortalProvider>
    </div>
  );
}
