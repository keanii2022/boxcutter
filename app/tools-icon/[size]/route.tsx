import { toolsIcon } from '@/components/tools/toolsIcon';

const SIZES = new Set([192, 512]);

export async function GET(_request: Request, { params }: { params: Promise<{ size: string }> }) {
  const px = Number((await params).size);
  if (!SIZES.has(px)) return new Response('Not found', { status: 404 });
  return toolsIcon(px);
}
