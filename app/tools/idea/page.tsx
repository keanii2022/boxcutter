import type { Metadata } from 'next';
import { IdeaStarter } from '@/components/portal/desk/idea/IdeaStarter';

export const metadata: Metadata = { title: 'Idea starter' };

export default function Page() {
  return <IdeaStarter />;
}
