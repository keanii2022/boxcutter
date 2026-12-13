import type { Metadata, Viewport } from 'next';
import { ToolsShell } from '@/components/tools/ToolsShell';
import '../portal/portal.css';

export const metadata: Metadata = {
  title: { default: 'Free tools for small businesses | BoxCutter', template: '%s | BoxCutter free tools' },
  description: 'Make a quote, a review card, a reply to a tricky customer, or a price for your idea. Free, on your phone, no sign-up.',
  manifest: '/tools.webmanifest',
  appleWebApp: { capable: true, title: 'Free tools', statusBarStyle: 'black-translucent' },
  formatDetection: { telephone: false, date: false, email: false, address: false },
};

export const viewport: Viewport = {
  themeColor: '#07080b',
  colorScheme: 'dark',
  viewportFit: 'cover',
};

export default function ToolsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="p-app">
      <ToolsShell>{children}</ToolsShell>
    </div>
  );
}
