import type { Metadata } from 'next';
import { JackOrMe } from '@/components/tools/JackOrMe';
import { IdeaStarter } from '@/components/portal/desk/idea/IdeaStarter';

export const metadata: Metadata = { title: 'Idea starter' };

export default function Page() {
  return (
    <JackOrMe tool="idea">
      <IdeaStarter />
    </JackOrMe>
  );
}
