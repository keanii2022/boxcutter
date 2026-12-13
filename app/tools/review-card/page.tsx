import type { Metadata } from 'next';
import { JackOrMe } from '@/components/tools/JackOrMe';
import { ReviewCardTool } from '@/components/portal/desk/review-card/ReviewCardTool';

export const metadata: Metadata = { title: 'Review card' };

export default function Page() {
  return (
    <JackOrMe tool="review-card">
      <ReviewCardTool />
    </JackOrMe>
  );
}
