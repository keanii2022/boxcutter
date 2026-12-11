import type { Metadata } from 'next';
import { ReviewCardTool } from '@/components/portal/desk/review-card/ReviewCardTool';

export const metadata: Metadata = { title: 'Review card' };

export default function Page() {
  return <ReviewCardTool />;
}
