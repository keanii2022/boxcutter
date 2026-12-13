import type { Metadata } from 'next';
import { QuoteMaker } from '@/components/portal/desk/quote/QuoteMaker';

export const metadata: Metadata = { title: 'Quote maker' };

export default function Page() {
  return <QuoteMaker />;
}
