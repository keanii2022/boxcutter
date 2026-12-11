import type { Metadata } from 'next';
import { Replies } from '@/components/portal/desk/replies/Replies';

export const metadata: Metadata = { title: 'Reply helper' };

export default function Page() {
  return <Replies />;
}
