import type { Metadata } from 'next';
import { ToolsHub } from '@/components/tools/ToolsHub';

export const metadata: Metadata = {
  title: { absolute: 'Free tools for small businesses | BoxCutter' },
  alternates: { canonical: '/tools' },
};

export default function Page() {
  return <ToolsHub />;
}
