import type { Metadata } from 'next';
import { JackOrMe } from '@/components/tools/JackOrMe';
import { Replies } from '@/components/portal/desk/replies/Replies';

export const metadata: Metadata = { title: 'Reply helper' };

export default function Page() {
  return (
    <JackOrMe tool="replies">
      <Replies />
    </JackOrMe>
  );
}
