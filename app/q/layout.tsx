import type { Metadata, Viewport } from 'next';
import '../portal/portal.css';

export const metadata: Metadata = {
  title: 'Your quote',
  robots: { index: false, follow: false },
  formatDetection: { telephone: false, date: false, email: false, address: false },
};

export const viewport: Viewport = { themeColor: '#f3f1ec', colorScheme: 'light' };

export default function SharedQuoteLayout({ children }: { children: React.ReactNode }) {
  return <div className="p-app">{children}</div>;
}
