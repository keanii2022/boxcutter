import type { Metadata } from 'next';
import { JackOrMe } from '@/components/tools/JackOrMe';
import { QuoteMaker } from '@/components/portal/desk/quote/QuoteMaker';

export const metadata: Metadata = { title: 'Quote maker' };

export default function Page() {
  return (
    <JackOrMe tool="quote">
      <QuoteMaker />
    </JackOrMe>
  );
}
